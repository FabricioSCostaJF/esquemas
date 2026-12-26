#!/usr/bin/env bash
# Monta dist/ — o que vai para a Hostinger: o app do web/ + api/, lib/ e .htaccess do server/. O ensaio/ fica de fora.
set -euo pipefail
cd "$(dirname "$0")/.."
( cd web && { [ -d node_modules ] || npm ci --no-audit --no-fund; } && npm run build --silent )
cp -a server/api server/lib server/.htaccess dist/
if grep -rqE 'entrar_ensaio *\(array' dist; then echo "o login de teste foi parar em dist/" >&2; exit 1; fi
echo "dist/ pronto: $(find dist -type f | wc -l) arquivos"
