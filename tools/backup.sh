#!/usr/bin/env bash
# Backup de produção antes de publicar. Roda tudo NO SERVIDOR (os dados das pessoas não descem para cá):
#   esquemas-private/backups/esquemas-db-<data>.sql.gz e esquemas-site-<data>.tar.gz, os 10 mais recentes de cada.
# A senha do banco vai num arquivo temporário 0600, nunca na linha de comando. Primeira publicação: não há o que guardar.
set -euo pipefail
cd "$(dirname "$0")/.."
. "${ESQUEMAS_ACCOUNTS:-$HOME/workspace/dockers/.accounts}" # sem `set -a`: só o SSHPASS vai para os programas chamados
export SSHPASS="$HOSTINGER_PASS"

sshpass -e ssh -p 65002 -o StrictHostKeyChecking=accept-new "$HOSTINGER_USER@$HOSTINGER_HOST" bash -s -- "$HOSTINGER_FOLDER" <<'REMOTO'
set -euo pipefail
pub="${1%/}"; priv="$(dirname "$pub")/esquemas-private"; site="$pub/esquemas"; dir="$priv/backups"
if [ ! -f "$priv/config.php" ] && [ -f "$site/api/index.php" ] && [ -f "$site/manifest.webmanifest" ]; then
  # Publicado sem contas: não há banco, guarda só o site.
  umask 077; mkdir -p "$dir"; ts=$(TZ=America/Sao_Paulo date +%Y%m%d-%H%M%S)
  tar -czf "$dir/esquemas-site-$ts.tar.gz" -C "$site" .
  ls -1t "$dir"/esquemas-site-*.tar.gz 2>/dev/null | tail -n +11 | xargs -r rm -f
  echo "backup ok (sem contas): esquemas-site-$ts.tar.gz"; exit 0
fi
if [ ! -f "$priv/config.php" ]; then
  # Primeira publicação: a pasta tem de estar vazia (fora a página padrão da Hostinger), porque o deploy apaga o que sobra.
  sobra=$(find "$site" -mindepth 1 -maxdepth 1 ! -name default.php ! -name .well-known ! -name cgi-bin 2>/dev/null | head -5 || true)
  [ -z "$sobra" ] || { echo "public_html/esquemas já tem arquivos de outra coisa: confira antes de publicar" >&2; echo "$sobra" >&2; exit 1; }
  echo "primeira publicação: sem backup"; exit 0
fi
umask 077; mkdir -p "$dir"; ts=$(TZ=America/Sao_Paulo date +%Y%m%d-%H%M%S)
cnf=$(mktemp "$dir/.cnf.XXXXXX"); trap 'rm -f "$cnf"' EXIT
name=$(php -d display_errors=stderr -r '
  $c = (require $argv[1])["db"];
  file_put_contents($argv[2], sprintf("[client]\nhost=%s\nport=%d\nuser=%s\npassword=\"%s\"\n", $c["host"], (int)($c["port"] ?? 3306), $c["user"], addcslashes($c["pass"], "\\\"")));
  echo $c["name"];' "$priv/config.php" "$cnf")
out="$dir/esquemas-db-$ts.sql.gz"
dump=$(command -v mariadb-dump || command -v mysqldump)
"$dump" --defaults-extra-file="$cnf" --single-transaction --quick --no-tablespaces --default-character-set=utf8mb4 "$name" | gzip -9 > "$out" || { rm -f "$out"; echo "dump do banco falhou" >&2; exit 1; }
zcat "$out" | tail -c 300 | grep -q 'Dump completed' || { rm -f "$out"; echo "dump incompleto" >&2; exit 1; }
[ -d "$site" ] && tar -czf "$dir/esquemas-site-$ts.tar.gz" -C "$site" .
find "$dir" -name 'esquemas-*.gz' -mtime +60 -delete
for p in 'esquemas-db-*.sql.gz' 'esquemas-site-*.tar.gz'; do ls -1t "$dir"/$p 2>/dev/null | tail -n +11 | xargs -r rm -f; done
echo "backup ok: esquemas-db-$ts.sql.gz ($(du -k "$out" | cut -f1) KB)"
REMOTO
