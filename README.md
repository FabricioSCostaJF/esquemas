# Esquemas

Lousa livre para criar mapas e fluxos e baixar em PNG: **https://esquemas.fabriciojf.net** (a publicar). Nasceu do módulo
Esquemas do Lapidário (22/12/2026); os dois são independentes, mas trocam elementos por copiar e colar, e o app abre o
`esquemas.json` do Lapidário em "Abrir uma cópia".

## Como é feito

| Pasta | O quê |
|---|---|
| `web/` | React + Vite + Tailwind. `modulos/esquemas/` é a lousa; `Dicas.tsx` é o botão Dicas (mudou escrita, atalho ou ferramenta? atualize o `montar()` dele); `nucleo/armazem.ts` guarda e sincroniza; `Conta.tsx` é o login |
| `server/` | API em PHP 8.2 + PDO (`api/index.php?r=<rota>`), `lib/` (config, conta, esquemas, tabelas) e o `.htaccess` (https, CSP) |
| `ensaio/` | configuração local e **login de teste**; nunca vai para `dist/` |
| `testes/` | `token.php`, `api.mjs`, `app.mjs` |
| `tools/` | `build.sh`, `backup.sh`, `deploy.sh` |

## Onde ficam os esquemas

- **Sem login:** só no IndexedDB do navegador (espaço `anon`). Nada vai para o servidor.
- **Com login:** grava no navegador primeiro e depois na conta. Sem internet ou com a sessão vencida, fica marcado para
  enviar e segue depois.
- **Versões:** cada esquema tem `rev`. Gravar com `rev` velha dá 409 e ficam as duas versões, a daqui como
  "(outra versão, data)". Se a resposta se perdeu mas o conteúdo já chegou, só adota a `rev`.
- **Abas:** `BroadcastChannel` avisa, `navigator.locks` deixa uma sincronizar por vez.
- **Fechar a página:** o que estava sendo gravado vai também para o `localStorage` (`esq.urgente`), que é imediato.
- **Conta certa:** toda rota de esquema leva `X-Esquemas-Conta`; se a sessão do navegador já é de outra conta, o servidor
  recusa (401 com `outraConta`) e a aba recarrega sem reenviar. Rota nova com dados da conta usa `conta_certa()`.
- **Escrita em andamento:** conflito e novidade de outro aparelho esperam a pessoa parar de escrever (`escrevendoEm`).
- **Hospedagem:** nada de `link()`, `exec()` e afins no PHP do site: a Hostinger costuma desligar, e no PHP 8 isso derruba o pedido.
- **Esquema aberto:** é de cada aba (`sessionStorage`). **Excluir** tem "Desfazer" por 8 segundos (`restaurar`).
- **Sair** apaga a cópia da conta deste navegador, com aviso se algo não subiu.
- **Limites por conta:** 200 esquemas, 2 MB cada, 20 MB no total, com teto de 1 GB para o serviço inteiro (`server/lib/base.php`; mudou, mude `termos.html`).

## Login

Google Identity Services: o navegador recebe um ID token e o servidor confere assinatura, emissor, destinatário, validade,
e-mail verificado e o nonce deste navegador (`server/lib/conta.php`). Só usa o **ID do cliente**, que é público; não há
chave secreta. A sessão é um cookie HttpOnly de 30 dias, e o banco guarda só o resumo dele. O script do Google só carrega ao
abrir a janela de entrar.

## Rodar e publicar

```bash
tools/build.sh && docker compose up -d      # http://localhost:8097
docker run --rm -v $PWD:/e:ro php:8.2-cli php /e/testes/token.php
export PLAYWRIGHT=/caminho/do/playwright/index.mjs   # app.mjs e uso.mjs; sem isso, usa o pacote `playwright` instalado
node testes/api.mjs & node testes/app.mjs & node testes/uso.mjs & wait
tools/deploy.sh --sem-conta                 # publica sem login nem banco (tudo no navegador)
tools/deploy.sh                             # publica com login do Google (pede o banco e o ID do cliente)
```

## Voltar uma publicação

`tools/backup.sh` guarda o site e o banco em `esquemas-private/backups/` antes de cada deploy (10 mais recentes, até 60 dias).
Site: extrair o `esquemas-site-<data>.tar.gz` em `public_html/esquemas/`. Banco: só se os dados estragaram, porque volta também
o que as pessoas salvaram depois.
