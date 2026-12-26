<?php
declare(strict_types=1);

// Login com o Google (só o ID token: não há senha nem segredo do Google aqui) e sessão em cookie HttpOnly.

function https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
}

/** `__Host-` prende o cookie a este endereço e ao https; no ensaio (http) vai sem o prefixo. */
function nome_cookie(string $n): string
{
    return (https() ? '__Host-' : '') . $n;
}

function por_cookie(string $n, string $v, int $expira): void
{
    setcookie(nome_cookie($n), $v, ['expires' => $expira, 'path' => '/', 'secure' => https(), 'httponly' => true, 'samesite' => 'Lax']);
}

function ler_cookie(string $n): string
{
    $v = $_COOKIE[nome_cookie($n)] ?? '';
    return is_string($v) && preg_match('/^[a-f0-9]{64}$/', $v) ? $v : '';
}

function b64url(string $s): string
{
    $r = base64_decode(strtr($s, '-_', '+/'), true);
    if ($r === false) falha(401, 'Login inválido.');
    return $r;
}

/**
 * Confere o ID token do Google: assinatura RS256 com a chave pública dele, emissor, destinatário (o nosso ID de
 * cliente), validade, e-mail verificado e o nonce deste navegador. `$certs` = kid → certificado PEM.
 */
function conferir_token(string $jwt, string $cliente, string $nonce, array $certs, int $agora): array
{
    $p = explode('.', $jwt);
    if ($cliente === '' || count($p) !== 3 || strlen($jwt) > 8192) falha(401, 'Login inválido.');
    $cab = json_decode(b64url($p[0]), true);
    $d = json_decode(b64url($p[1]), true);
    if (!is_array($cab) || !is_array($d) || ($cab['alg'] ?? '') !== 'RS256') falha(401, 'Login inválido.');
    $kid = $cab['kid'] ?? null;
    if (!is_string($kid) || !isset($certs[$kid])) falha(401, 'Login inválido.', ['kid' => true]);
    if (openssl_verify("$p[0].$p[1]", b64url($p[2]), $certs[$kid], OPENSSL_ALGO_SHA256) !== 1) falha(401, 'Login inválido.');
    $bom = in_array($d['iss'] ?? '', ['https://accounts.google.com', 'accounts.google.com'], true)
        && ($d['aud'] ?? null) === $cliente
        && is_int($d['exp'] ?? null) && $d['exp'] > $agora - 30
        && is_int($d['iat'] ?? null) && $d['iat'] < $agora + 300
        && is_string($d['sub'] ?? null) && $d['sub'] !== '' && strlen($d['sub']) <= 64
        && is_string($d['nonce'] ?? null) && $nonce !== '' && hash_equals($nonce, $d['nonce']);
    if (!$bom) falha(401, 'O login expirou. Tente de novo.');
    if (($d['email_verified'] ?? false) !== true || !is_string($d['email'] ?? null)) falha(403, 'O e-mail desta conta Google não está verificado.');
    return $d;
}

/** Certificados públicos do Google, guardados na pasta privada pelo tempo que ele manda. */
function certificados(bool $renovar = false): array
{
    $f = pasta_privada() . '/google-certs.json';
    $g = is_file($f) ? json_decode((string)file_get_contents($f), true) : null;
    $tem = is_array($g) && is_array($g['certs'] ?? null);
    if ($tem && $g['ate'] > time() && !($renovar && $g['lido'] < time() - 60)) return $g['certs'];
    $max = 3600;
    $ch = curl_init('https://www.googleapis.com/oauth2/v1/certs');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_HEADERFUNCTION => function ($c, string $h) use (&$max) {
            if (preg_match('/^cache-control:.*max-age=(\d+)/i', $h, $m)) $max = min(86400, max(300, (int)$m[1]));
            return strlen($h);
        },
    ]);
    $r = curl_exec($ch);
    $ok = curl_getinfo($ch, CURLINFO_RESPONSE_CODE) === 200;
    $certs = $ok && is_string($r) ? json_decode($r, true) : null;
    if (!is_array($certs) || !$certs) falha(503, 'Não consegui falar com o Google agora. Tente de novo em instantes.');
    file_put_contents($f, json_encode(['ate' => time() + $max, 'lido' => time(), 'certs' => $certs]), LOCK_EX);
    return $certs;
}

function entrar_google(string $jwt): array
{
    $n = ler_cookie('esq_nonce');
    $nonce = $n === '' ? '' : hash('sha256', $n);
    $cliente = (string)(config()['google_client_id'] ?? '');
    try {
        $d = conferir_token($jwt, $cliente, $nonce, certificados(), time());
    } catch (Falha $e) {
        if (!isset($e->extra['kid'])) throw $e;
        $d = conferir_token($jwt, $cliente, $nonce, certificados(true), time()); // o Google trocou de chave
    }
    por_cookie('esq_nonce', '', 1);
    return abrir_conta($d['sub'], $d['email'], (string)($d['name'] ?? ''), (string)($d['picture'] ?? ''));
}

function abrir_conta(string $sub, string $email, string $nome, string $foto): array
{
    if (!preg_match('~^https://lh3\.googleusercontent\.com/[\w\-./=]+$~', $foto) || strlen($foto) > 500) $foto = '';
    $agora = time();
    sql(
        'INSERT INTO esq_usuarios (google_sub, email, nome, foto, criado, visto) VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE email = VALUES(email), nome = VALUES(nome), foto = VALUES(foto), visto = VALUES(visto)',
        [$sub, mb_substr($email, 0, 254), mb_substr($nome, 0, 120), $foto, $agora, $agora]
    );
    $u = linha('SELECT id, email, nome, foto FROM esq_usuarios WHERE google_sub = ?', [$sub]);
    $velho = ler_cookie('esq_sessao');
    if ($velho !== '') sql('DELETE FROM esq_sessoes WHERE token = ?', [hash('sha256', $velho)]);
    $t = bin2hex(random_bytes(32));
    $expira = $agora + SESSAO_DIAS * 86400;
    sql('INSERT INTO esq_sessoes (token, usuario_id, expira) VALUES (?, ?, ?)', [hash('sha256', $t), $u['id'], $expira]);
    por_cookie('esq_sessao', $t, $expira);
    return $u;
}

function usuario(): ?array
{
    $t = ler_cookie('esq_sessao');
    if ($t === '') return null;
    $h = hash('sha256', $t);
    $u = linha(
        'SELECT u.id, u.email, u.nome, u.foto, s.expira FROM esq_sessoes s JOIN esq_usuarios u ON u.id = s.usuario_id WHERE s.token = ? AND s.expira > ?',
        [$h, time()]
    );
    if (!$u) return null;
    if ($u['expira'] < time() + SESSAO_DIAS * 43200) { // passou da metade: renova
        $expira = time() + SESSAO_DIAS * 86400;
        sql('UPDATE esq_sessoes SET expira = ? WHERE token = ?', [$expira, $h]);
        por_cookie('esq_sessao', $t, $expira);
    }
    unset($u['expira']);
    return $u;
}

function exigir_usuario(): array
{
    return usuario() ?? falha(401, 'Entre de novo na sua conta.');
}

/** O navegador diz de qual conta fala: uma aba que ainda está na conta anterior não lê nem grava na nova. */
function conta_certa(): array
{
    $u = exigir_usuario();
    if (($_SERVER['HTTP_X_ESQUEMAS_CONTA'] ?? '') !== (string)$u['id']) falha(401, 'A conta deste navegador mudou. Recarregue a página.', ['outraConta' => true]);
    return $u;
}

function publico(?array $u): ?array
{
    return $u ? ['id' => (string)$u['id'], 'email' => $u['email'], 'nome' => $u['nome'], 'foto' => $u['foto']] : null;
}
