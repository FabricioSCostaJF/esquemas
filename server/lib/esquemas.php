<?php
declare(strict_types=1);

// Esquemas da conta. Toda consulta leva o usuario_id da sessão. `rev` é a versão: quem grava diz de qual partiu; se o
// servidor já tem outra, responde 409 com ela e o navegador guarda as duas.

function id_esquema(array $c): string
{
    $id = $c['id'] ?? null;
    if (!is_string($id) || !preg_match('/^[\w-]{1,80}$/D', $id)) falha(422, 'Esquema inválido.');
    return $id;
}

function rev_de(array $c): int
{
    $r = $c['rev'] ?? null;
    if (!is_int($r) || $r < 0) falha(422, 'Versão inválida.');
    return $r;
}

/** O texto que será guardado. A forma fina (cores, tamanhos) é do navegador, que normaliza tudo o que lê. */
function dados_de(array $c, string $id): string
{
    $t = $c['dados'] ?? null;
    if (!is_string($t)) falha(422, 'Esquema inválido.');
    if (strlen($t) > MAX_BYTES) falha(413, 'Este esquema passou do tamanho que a conta guarda (2 MB).');
    $e = json_decode($t, true, 6);
    if (!is_array($e) || ($e['id'] ?? null) !== $id || !is_array($e['nos'] ?? null) || !is_array($e['fios'] ?? null)) falha(422, 'Esquema inválido.');
    if (count($e['nos']) > 5000 || count($e['fios']) > 10000) falha(413, 'Este esquema tem elementos demais para a conta.');
    return $t;
}

function listar_esquemas(int $u): array
{
    return array_map(
        fn($l) => ['id' => $l['id'], 'rev' => (int)$l['rev']],
        sql('SELECT id, rev FROM esq_esquemas WHERE usuario_id = ?', [$u])->fetchAll()
    );
}

function ler_esquema(int $u, string $id): array
{
    $l = linha('SELECT rev, dados FROM esq_esquemas WHERE usuario_id = ? AND id = ?', [$u, $id]);
    if (!$l) falha(404, 'Esquema não encontrado.');
    return ['rev' => (int)$l['rev'], 'dados' => $l['dados']];
}

/** Uma gravação de cada vez por conta: a trava na linha do usuário faz a cota e a versão valerem. */
function na_conta(int $u, callable $fn): array
{
    $pdo = banco();
    $pdo->beginTransaction();
    try {
        if (!linha('SELECT id FROM esq_usuarios WHERE id = ? FOR UPDATE', [$u])) falha(401, 'Entre de novo na sua conta.');
        $r = $fn();
        $pdo->commit();
        return $r;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function salvar_esquema(int $u, string $id, int $rev, string $dados): array
{
    return na_conta($u, function () use ($u, $id, $rev, $dados) {
        $l = linha('SELECT rev, dados, bytes FROM esq_esquemas WHERE usuario_id = ? AND id = ?', [$u, $id]);
        if ((int)($l['rev'] ?? 0) !== $rev) falha(409, 'Este esquema mudou em outro aparelho.', ['rev' => (int)($l['rev'] ?? 0), 'dados' => $l['dados'] ?? null]);
        $s = linha('SELECT COUNT(*) AS n, COALESCE(SUM(bytes), 0) AS b FROM esq_esquemas WHERE usuario_id = ?', [$u]);
        if (!$l && (int)$s['n'] >= MAX_ESQUEMAS) falha(413, 'Sua conta chegou ao limite de ' . MAX_ESQUEMAS . ' esquemas.');
        if ((int)$s['b'] - (int)($l['bytes'] ?? 0) + strlen($dados) > MAX_CONTA) falha(413, 'Sua conta chegou ao limite de espaço (20 MB).');
        if (strlen($dados) > (int)($l['bytes'] ?? 0) && uso_do_servico() + strlen($dados) > MAX_SERVICO) falha(413, 'O espaço do serviço está cheio no momento.');
        if ($l) sql('UPDATE esq_esquemas SET rev = rev + 1, dados = ?, bytes = ?, mudado = ? WHERE usuario_id = ? AND id = ?', [$dados, strlen($dados), time(), $u, $id]);
        else sql('INSERT INTO esq_esquemas (usuario_id, id, rev, dados, bytes, mudado) VALUES (?, ?, 1, ?, ?, ?)', [$u, $id, $dados, strlen($dados), time()]);
        return ['rev' => $rev + 1];
    });
}

function excluir_esquema(int $u, string $id, int $rev): array
{
    return na_conta($u, function () use ($u, $id, $rev) {
        $l = linha('SELECT rev, dados FROM esq_esquemas WHERE usuario_id = ? AND id = ?', [$u, $id]);
        if ($l && (int)$l['rev'] !== $rev) falha(409, 'Este esquema mudou em outro aparelho.', ['rev' => (int)$l['rev'], 'dados' => $l['dados']]);
        sql('DELETE FROM esq_esquemas WHERE usuario_id = ? AND id = ?', [$u, $id]);
        return ['ok' => true];
    });
}
