<?php
declare(strict_types=1);
// Conferência do ID token do Google com chaves geradas aqui.  php testes/token.php
require __DIR__ . '/../server/lib/base.php';
require __DIR__ . '/../server/lib/conta.php';
function par(): array
{
    $k = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
    openssl_x509_export(openssl_csr_sign(openssl_csr_new(['commonName' => 'teste'], $k), null, $k, 1), $pem);
    return [$k, $pem];
}
[$k, $pem] = par();
[$outra] = par();
$b = fn(string $s) => rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
$agora = 1_800_000_000;
$bom = ['iss' => 'https://accounts.google.com', 'aud' => 'cliente-1', 'sub' => '1234567890', 'email' => 'a@exemplo.com', 'email_verified' => true, 'iat' => $agora - 10, 'exp' => $agora + 3600, 'nonce' => 'n1', 'name' => 'Ana'];
$fazer = function (array $d, $chave, array $cab = ['alg' => 'RS256', 'kid' => 'k1']) use ($b) {
    $t = $b(json_encode($cab)) . '.' . $b(json_encode($d));
    openssl_sign($t, $s, $chave, OPENSSL_ALGO_SHA256);
    return "$t." . $b($s);
};
$hs = function () use ($b, $bom, $pem) {
    $t = $b('{"alg":"HS256","kid":"k1"}') . '.' . $b(json_encode($bom));
    return "$t." . $b(hash_hmac('sha256', $t, $pem, true));
};
$partes = explode('.', $fazer($bom, $k));
$casos = [
    'válido' => [$fazer($bom, $k), true],
    'emissor sem https' => [$fazer(['iss' => 'accounts.google.com'] + $bom, $k), true],
    'assinado por outra chave' => [$fazer($bom, $outra), false],
    'conteúdo trocado' => ["$partes[0]." . $b(json_encode(['sub' => '999'] + $bom)) . ".$partes[2]", false],
    'alg none' => [$b('{"alg":"none","kid":"k1"}') . ".$partes[1].", false],
    'HS256 com o certificado' => [$hs(), false],
    'kid desconhecido' => [$fazer($bom, $k, ['alg' => 'RS256', 'kid' => 'k9']), false],
    'aud de outro app' => [$fazer(['aud' => 'cliente-2'] + $bom, $k), false],
    'aud em lista' => [$fazer(['aud' => ['cliente-1', 'x']] + $bom, $k), false],
    'emissor errado' => [$fazer(['iss' => 'https://accounts.google.com.mal.com'] + $bom, $k), false],
    'vencido' => [$fazer(['exp' => $agora - 60] + $bom, $k), false],
    'emitido no futuro' => [$fazer(['iat' => $agora + 900] + $bom, $k), false],
    'nonce de outro navegador' => [$fazer(['nonce' => 'n2'] + $bom, $k), false],
    'sem nonce' => [$fazer(array_diff_key($bom, ['nonce' => 1]), $k), false],
    'e-mail não verificado' => [$fazer(['email_verified' => false] + $bom, $k), false],
    'lixo' => ['a.b.c', false],
];
$ruim = 0;
foreach ($casos as $nome => [$t, $passa]) {
    try {
        $r = conferir_token($t, 'cliente-1', 'n1', ['k1' => $pem], $agora)['sub'] === '1234567890';
    } catch (Falha) {
        $r = false;
    }
    echo ($r === $passa ? ' ok     ' : ' FALHOU ') . ($passa ? 'aceita ' : 'recusa ') . "$nome\n";
    $ruim += $r !== $passa;
}
foreach ([['', 'n1'], ['cliente-1', '']] as [$c, $n]) {
    try { conferir_token($fazer(['aud' => $c, 'nonce' => $n] + $bom, $k), $c, $n, ['k1' => $pem], $agora); $ruim++; echo " FALHOU aceitou sem cliente/nonce\n"; } catch (Falha) { echo " ok     recusa sem cliente configurado ou sem nonce\n"; }
}
echo $ruim ? "$ruim FALHAS\n" : "TOKEN OK\n";
exit($ruim ? 1 : 0);
