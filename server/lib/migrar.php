<?php
declare(strict_types=1);

// Cria as tabelas. Só pela linha de comando (tools/deploy.sh e o ensaio). Pode rodar de novo: não mexe no que já existe.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require __DIR__ . '/base.php';

const TABELAS = [
    'CREATE TABLE IF NOT EXISTS esq_usuarios (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        google_sub VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
        email VARCHAR(254) NOT NULL,
        nome VARCHAR(120) NOT NULL,
        foto VARCHAR(500) NOT NULL,
        criado INT UNSIGNED NOT NULL,
        visto INT UNSIGNED NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
    'CREATE TABLE IF NOT EXISTS esq_sessoes (
        token CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
        usuario_id INT UNSIGNED NOT NULL,
        expira INT UNSIGNED NOT NULL,
        KEY k_expira (expira),
        CONSTRAINT esq_fk_sessao FOREIGN KEY (usuario_id) REFERENCES esq_usuarios (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
    'CREATE TABLE IF NOT EXISTS esq_esquemas (
        usuario_id INT UNSIGNED NOT NULL,
        id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        rev INT UNSIGNED NOT NULL,
        dados MEDIUMTEXT NOT NULL,
        bytes INT UNSIGNED NOT NULL,
        mudado INT UNSIGNED NOT NULL,
        PRIMARY KEY (usuario_id, id),
        KEY k_bytes (bytes),
        CONSTRAINT esq_fk_esquema FOREIGN KEY (usuario_id) REFERENCES esq_usuarios (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
    'CREATE TABLE IF NOT EXISTS esq_limites (
        chave CHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
        inicio INT UNSIGNED NOT NULL,
        n INT UNSIGNED NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
];
foreach (TABELAS as $t) banco()->exec($t);
if (!linha("SHOW INDEX FROM esq_esquemas WHERE Key_name = 'k_bytes'")) banco()->exec('ALTER TABLE esq_esquemas ADD KEY k_bytes (bytes)');
limpar(time());
echo 'tabelas prontas: ' . count(TABELAS) . "\n";
