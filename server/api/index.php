<?php
declare(strict_types=1);

// Roteador único: /api/index.php?r=<rota>. Leitura por GET; tudo o que muda algo, por POST.
ini_set('display_errors', '0');
ini_set('memory_limit', '256M'); // abrir o JSON de um esquema no teto pede mais que o padrão
header_remove('X-Powered-By');
require __DIR__ . '/../lib/base.php';
require __DIR__ . '/../lib/conta.php';
require __DIR__ . '/../lib/esquemas.php';

// Login de teste: só existe no ensaio local. O arquivo fica fora do que é publicado (ver docker-compose.yml).
$ensaio = getenv('ESQUEMAS_ENSAIO');
if ($ensaio && is_file($ensaio)) require $ensaio;

/** Pedido de outro site não passa: cabeçalho próprio (obriga preflight), JSON e a mesma origem. */
function exigir_post(): void
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') falha(405, 'Use POST.');
    $origem = $_SERVER['HTTP_ORIGIN'] ?? '';
    $meu = (https() ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? '');
    if (($_SERVER['HTTP_X_ESQUEMAS'] ?? '') !== '1' || !str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') || ($origem !== '' && $origem !== $meu)) {
        falha(403, 'Pedido recusado.');
    }
}

try {
    $r = $_GET['r'] ?? '';
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    $lendo = in_array($r, ['eu', 'esquemas', 'esquema'], true);
    if (!$lendo) exigir_post();
    elseif ($_SERVER['REQUEST_METHOD'] !== 'GET') falha(405, 'Use GET.');
    if (!conta_ligada()) {
        if ($r === 'eu') responder(['usuario' => null, 'google' => '', 'ensaio' => false, 'contas' => false]);
        falha(503, 'O login ainda não está ligado neste site.');
    }

    switch ($r) {
        case 'eu':
            responder(['usuario' => publico(usuario()), 'google' => (string)(config()['google_client_id'] ?? ''), 'ensaio' => function_exists('entrar_ensaio'), 'contas' => true]);

        case 'login/nonce':
            frear("nonce|$ip", 60, 600);
            $n = bin2hex(random_bytes(32));
            por_cookie('esq_nonce', $n, time() + 1800);
            responder(['nonce' => hash('sha256', $n)]);

        case 'login/google':
            frear("login|$ip", 30, 600);
            $t = corpo()['credential'] ?? null;
            if (!is_string($t)) falha(422, 'Login inválido.');
            responder(['usuario' => publico(entrar_google($t))]);

        case 'login/ensaio':
            if (!function_exists('entrar_ensaio')) falha(404, 'Rota desconhecida.');
            responder(['usuario' => publico(entrar_ensaio(corpo()))]);

        case 'sair':
            $t = ler_cookie('esq_sessao');
            if ($t !== '') sql('DELETE FROM esq_sessoes WHERE token = ?', [hash('sha256', $t)]);
            por_cookie('esq_sessao', '', 1);
            responder(['ok' => true]);

        case 'conta/excluir':
            $u = conta_certa();
            if ((corpo()['confirmo'] ?? null) !== true) falha(422, 'Falta confirmar.');
            sql('DELETE FROM esq_usuarios WHERE id = ?', [$u['id']]); // sessões e esquemas vão junto (chave estrangeira)
            por_cookie('esq_sessao', '', 1);
            responder(['ok' => true]);

        case 'esquemas':
            $u = conta_certa();
            frear("ler|{$u['id']}", 2000, 300);
            responder(['esquemas' => listar_esquemas((int)$u['id'])]);

        case 'esquema':
            $u = conta_certa();
            frear("ler|{$u['id']}", 2000, 300);
            responder(ler_esquema((int)$u['id'], id_esquema($_GET)));

        case 'esquema/salvar':
            $u = conta_certa();
            frear("gravar|{$u['id']}", 900, 300);
            $c = corpo(CORPO_ESQUEMA);
            $id = id_esquema($c);
            responder(salvar_esquema((int)$u['id'], $id, rev_de($c), dados_de($c, $id)));

        case 'esquema/excluir':
            $u = conta_certa();
            frear("gravar|{$u['id']}", 900, 300);
            responder(excluir_esquema((int)$u['id'], id_esquema(corpo()), rev_de(corpo())));

        default:
            falha(404, 'Rota desconhecida.');
    }
} catch (Falha $e) {
    responder(['erro' => $e->getMessage()] + $e->extra, $e->status);
} catch (Throwable $e) {
    registrar_erro($e);
    responder(['erro' => 'O servidor falhou. Tente de novo em instantes.'], 500);
}
