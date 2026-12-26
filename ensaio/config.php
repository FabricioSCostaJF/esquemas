<?php
// Configuração do ensaio local (docker-compose.yml). A de produção é gravada na Hostinger pelo tools/deploy.sh.
return [
    'db' => ['host' => 'db', 'port' => 3306, 'name' => 'esquemas', 'user' => 'esquemas', 'pass' => 'esquemas'],
    'google_client_id' => (string)getenv('ESQUEMAS_GOOGLE_CLIENT_ID'),
];
