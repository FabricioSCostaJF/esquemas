#!/usr/bin/env bash
# Publica dist/ em https://esquemas.fabriciojf.net (pasta public_html/esquemas/). Rode tools/build.sh antes.
# Do .accounts: HOSTINGER_{HOST,USER,PASS,FOLDER}, HOSTINGER_ESQUEMAS_{HOST,DB,USER,PASS} e ESQUEMAS_GOOGLE_CLIENT_ID.
# O config.php (banco e ID do Google) vai pela entrada padrão para esquemas-private/, ao lado do public_html, em 0600.
# O --delete fica preso a public_html/esquemas/: o resto do domínio é de outros apps.
# --sem-conta: publica sem login nem banco (a lousa guarda tudo no navegador). Pede só HOSTINGER_{HOST,USER,PASS,FOLDER};
# o config.php fica de fora e a API responde "contas: false". Para ligar o login depois, rode sem a opção.
set -euo pipefail
cd "$(dirname "$0")/.."
SEM_CONTA=0; [ "${1:-}" = --sem-conta ] && SEM_CONTA=1
[ -f dist/index.html ] && [ -f dist/api/index.php ] || { echo "dist/ incompleto: rode tools/build.sh" >&2; exit 1; }
if grep -rqE 'CONTATO_AQUI|RESPONSAVEL_AQUI' dist; then echo "falta trocar CONTATO_AQUI e RESPONSAVEL_AQUI em web/public/privacidade.html e termos.html" >&2; exit 1; fi
if grep -rqE 'entrar_ensaio *\(array' dist; then echo "o login de teste está em dist/" >&2; exit 1; fi
. "${ESQUEMAS_ACCOUNTS:-$HOME/workspace/dockers/.accounts}" # sem `set -a`: só vai para os programas chamados o que é exportado abaixo
VARS="HOSTINGER_HOST HOSTINGER_USER HOSTINGER_PASS HOSTINGER_FOLDER"
[ $SEM_CONTA = 1 ] || VARS="$VARS HOSTINGER_ESQUEMAS_HOST HOSTINGER_ESQUEMAS_DB HOSTINGER_ESQUEMAS_USER HOSTINGER_ESQUEMAS_PASS ESQUEMAS_GOOGLE_CLIENT_ID"
for v in $VARS; do
  [ -n "${!v:-}" ] || { echo "falta $v no .accounts" >&2; exit 1; }
done
export SSHPASS="$HOSTINGER_PASS"
SSH="ssh -p 65002 -o StrictHostKeyChecking=accept-new"
DESTINO="$HOSTINGER_USER@$HOSTINGER_HOST"
PUB="${HOSTINGER_FOLDER%/}"; PRIV="$(dirname "$PUB")/esquemas-private"

tools/backup.sh

if [ $SEM_CONTA = 1 ]; then
  sshpass -e $SSH "$DESTINO" "[ ! -f '$PRIV/config.php' ]" || { echo "o servidor já tem contas (config.php): publicar --sem-conta as desligaria" >&2; exit 1; }
  sshpass -e $SSH "$DESTINO" "mkdir -p '$PRIV' '$PUB/esquemas' && chmod 700 '$PRIV' && chmod 755 '$PUB/esquemas'"
else
export HOSTINGER_ESQUEMAS_HOST HOSTINGER_ESQUEMAS_DB HOSTINGER_ESQUEMAS_USER HOSTINGER_ESQUEMAS_PASS ESQUEMAS_GOOGLE_CLIENT_ID
node -e '
  const e = process.env, s = (v) => "\x27" + v.replace(/[\\\x27]/g, "\\$&") + "\x27"
  process.stdout.write(`<?php\nreturn [\n  "db" => ["host" => ${s(e.HOSTINGER_ESQUEMAS_HOST)}, "port" => 3306, "name" => ${s(e.HOSTINGER_ESQUEMAS_DB)}, "user" => ${s(e.HOSTINGER_ESQUEMAS_USER)}, "pass" => ${s(e.HOSTINGER_ESQUEMAS_PASS)}],\n  "google_client_id" => ${s(e.ESQUEMAS_GOOGLE_CLIENT_ID)},\n];\n`)
' | sshpass -e $SSH "$DESTINO" "umask 077; mkdir -p '$PRIV' '$PUB/esquemas' && chmod 755 '$PUB/esquemas' && cat > '$PRIV/config.php.novo' && php -l '$PRIV/config.php.novo' >/dev/null && mv '$PRIV/config.php.novo' '$PRIV/config.php'"
fi

# Sobe inteiro para uma pasta ao lado, cria as tabelas a partir dela e só então troca: queda no meio não deixa o site misturado.
sshpass -e rsync -rlptz --delete --chmod=D755,F644 -e "$SSH" dist/ "$DESTINO:$PRIV/novo/"
MIGRAR="ESQUEMAS_PRIVATE='$PRIV' php '$PRIV/novo/lib/migrar.php';"; [ $SEM_CONTA = 1 ] && MIGRAR=
sshpass -e $SSH "$DESTINO" "set -e; $MIGRAR rsync -rlpt --delete --exclude=/.well-known '$PRIV/novo/' '$PUB/esquemas/'"

B=https://esquemas.fabriciojf.net
erro=0
chk() { local g; g=$(curl -s -o /dev/null -w '%{http_code}' "$2" || true); if [ "$g" = "$1" ]; then echo "ok   $g $2"; else echo "ERRO $g (esperado $1) $2"; erro=1; fi; }
chk 200 "$B/"
chk 200 "$B/privacidade"
chk 200 "$B/termos"
if [ $SEM_CONTA = 1 ]; then chk 503 "$B/api/index.php?r=esquemas"; else chk 401 "$B/api/index.php?r=esquemas"; fi
chk 403 "$B/lib/base.php"
chk 301 "http://esquemas.fabriciojf.net/"
eu=$(curl -s "$B/api/index.php?r=eu" || true)
if [ $SEM_CONTA = 1 ]; then
  if grep -q '"contas":false' <<<"$eu"; then echo "ok   sem contas: tudo fica no navegador"; else echo "ERRO em r=eu"; erro=1; fi
elif grep -q '"ensaio":false' <<<"$eu" && grep -q 'apps.googleusercontent.com' <<<"$eu"; then echo "ok   login do Google ligado, sem login de teste"; else echo "ERRO em r=eu"; erro=1; fi
exit $erro
