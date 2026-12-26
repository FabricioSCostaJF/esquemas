<?php
declare(strict_types=1);

// Base da API do Esquemas: configuração, erros, JSON e banco. PHP puro + PDO (hospedagem compartilhada da Hostinger).
// O config.php mora FORA do public_html (pasta `esquemas-private`) e é gravado pelo tools/deploy.sh.

const SESSAO_DIAS = 30;
const MAX_ESQUEMAS = 200;               // por conta
const MAX_BYTES = 2 * 1024 * 1024;      // por esquema
const MAX_CONTA = 20 * 1024 * 1024;     // soma da conta
const MAX_SERVICO = 1024 * 1024 * 1024; // soma de todas as contas: o banco cheio pararia todo mundo
const BACKUP_DIAS = 60;

mb_internal_encoding('UTF-8');

final class Falha extends Exception
{
    public function __construct(public int $status, string $msg, public array $extra = [])
    {
        parent::__construct($msg);
    }
}

function falha(int $status, string $msg, array $extra = []): never
{
    throw new Falha($status, $msg, $extra);
}

function responder(array $dados, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($dados, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    exit;
}

function pasta_privada(): string
{
    $env = getenv('ESQUEMAS_PRIVATE');
    return $env ? rtrim($env, '/') : dirname(__DIR__, 3) . '/esquemas-private';
}

/** Sem config.php na pasta privada, o site roda sem contas: a lousa guarda tudo no navegador e não há banco. */
function conta_ligada(): bool
{
    return is_file(pasta_privada() . '/config.php');
}

function config(): array
{
    static $c = null;
    if ($c === null) {
        $f = pasta_privada() . '/config.php';
        if (!is_file($f)) throw new RuntimeException('config.php não encontrado na pasta privada');
        $c = require $f;
    }
    return $c;
}

function registrar_erro(Throwable $e): void
{
    // Só a classe, a mensagem e o lugar: nunca o corpo do pedido.
    $l = sprintf("[%s] %s: %s @ %s:%d\n", date('c'), $e::class, $e->getMessage(), basename($e->getFile()), $e->getLine());
    @file_put_contents(pasta_privada() . '/erros.log', $l, FILE_APPEND | LOCK_EX);
}

function banco(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = config()['db'];
    return $pdo = new PDO(
        sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $c['host'], (int)($c['port'] ?? 3306), $c['name']),
        $c['user'],
        $c['pass'],
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_TIMEOUT => 8,
        ]
    );
}

function sql(string $sql, array $args = []): PDOStatement
{
    $st = banco()->prepare($sql);
    $st->execute($args);
    return $st;
}

function linha(string $sql, array $args = []): ?array
{
    return sql($sql, $args)->fetch() ?: null;
}

/** O teto padrão serve ao login e afins; só gravar esquema pede CORPO_ESQUEMA. */
const CORPO_ESQUEMA = MAX_BYTES * 2 + 4096; // o esquema vai como texto dentro do JSON: as aspas escapadas engordam

function corpo(int $teto = 16384): array
{
    static $d = null;
    if ($d !== null) return $d;
    $grande = $teto === CORPO_ESQUEMA ? 'Este esquema passou do tamanho que a conta guarda (2 MB).' : 'Pedido grande demais.';
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > $teto) falha(413, $grande);
    $bruto = file_get_contents('php://input', false, null, 0, $teto + 1) ?: '';
    if (strlen($bruto) > $teto) falha(413, $grande);
    $d = json_decode($bruto === '' ? '{}' : $bruto, true, 8);
    if (!is_array($d)) falha(400, 'Pedido inválido.');
    return $d;
}

/** Segredo só deste servidor, criado no primeiro uso: sem ele o resumo do IP não volta a ser IP. */
function segredo(): string
{
    static $s = '';
    if ($s !== '') return $s;
    // Trava comum em vez de link(): a hospedagem costuma desligar link(). Um arquivo pela metade é refeito.
    $h = fopen(pasta_privada() . '/segredo', 'c+');
    if (!$h || !flock($h, LOCK_EX)) throw new RuntimeException('segredo ilegível na pasta privada');
    $lido = (string)stream_get_contents($h);
    if (strlen($lido) !== 64) {
        $lido = bin2hex(random_bytes(32));
        chmod(pasta_privada() . '/segredo', 0600);
        ftruncate($h, 0);
        rewind($h);
        if (fwrite($h, $lido) !== 64 || !fflush($h)) throw new RuntimeException('não consegui gravar o segredo');
    }
    fclose($h);
    return $s = $lido;
}

function limpar(int $agora): void
{
    sql('DELETE FROM esq_limites WHERE inicio < ?', [$agora - 86400]);
    sql('DELETE FROM esq_sessoes WHERE expira < ?', [$agora]);
    foreach (glob(pasta_privada() . '/backups/esquemas-*.gz') ?: [] as $b) if (filemtime($b) < $agora - BACKUP_DIAS * 86400) @unlink($b);
}

/** Espaço usado por todas as contas, relido a cada minuto; acima de 80%, a cada gravação (e fica no erros.log). */
function uso_do_servico(): int
{
    $f = pasta_privada() . '/uso.json';
    $u = is_file($f) ? json_decode((string)file_get_contents($f), true) : null;
    $recente = is_array($u) && $u['quando'] > time() - 60;
    if ($recente && $u['bytes'] < MAX_SERVICO * 0.8) return (int)$u['bytes'];
    $b = (int)linha('SELECT COALESCE(SUM(bytes), 0) AS b FROM esq_esquemas')['b'];
    file_put_contents($f, json_encode(['quando' => $recente ? $u['quando'] : time(), 'bytes' => $b]), LOCK_EX);
    if (!$recente && $b > MAX_SERVICO * 0.8) registrar_erro(new RuntimeException(sprintf('espaço das contas em %d%% do teto', $b * 100 / MAX_SERVICO)));
    return $b;
}

/** Janela fixa por chave. A chave com IP vai resumida (não guardamos o IP). */
function frear(string $chave, int $max, int $segundos): void
{
    $k = substr(hash_hmac('sha256', $chave, segredo()), 0, 40);
    $agora = time();
    // MySQL avalia da esquerda para a direita: `n` olha o `inicio` antigo antes de ele mudar.
    sql(
        'INSERT INTO esq_limites (chave, inicio, n) VALUES (?, ?, 1)
         ON DUPLICATE KEY UPDATE n = IF(inicio <= ?, 1, n + 1), inicio = IF(inicio <= ?, VALUES(inicio), inicio)',
        [$k, $agora, $agora - $segundos, $agora - $segundos]
    );
    if ((int)linha('SELECT n FROM esq_limites WHERE chave = ?', [$k])['n'] > $max) falha(429, 'Muitos pedidos seguidos. Tente de novo em alguns minutos.');
    if (random_int(1, 50) === 1) limpar($agora);
}
