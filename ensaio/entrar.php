<?php
declare(strict_types=1);

// SÓ NO ENSAIO LOCAL. Entra sem o Google, com um e-mail inventado. O tools/build.sh não copia esta pasta para dist/.
function entrar_ensaio(array $c): array
{
    if (!preg_match('/^(localhost|127\.0\.0\.1):\d+$/', $_SERVER['HTTP_HOST'] ?? '')) falha(404, 'Rota desconhecida.');
    $email = $c['email'] ?? '';
    if (!is_string($email) || !preg_match('/^[\w.+-]{1,60}@exemplo\.com$/', $email)) falha(422, 'Use um e-mail @exemplo.com.');
    return abrir_conta('ensaio-' . substr(hash('sha256', $email), 0, 24), $email, ucfirst(strtok($email, '@')), '');
}
