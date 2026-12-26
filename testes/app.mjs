// As jornadas no navegador, contra o ensaio.  node testes/app.mjs   (fotos em .tmp/fotos)
// O Playwright vem de fora do projeto: PLAYWRIGHT aponta para o index.mjs dele (ou instale `playwright`).
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright')
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const B = 'http://localhost:8097'
const OUT = new URL('../.tmp/fotos/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const R = Date.now().toString(36)
const nav = await chromium.launch()
const falhas = []
const ok = (c, m, x = '') => { console.log(c ? ' ok ' : ' FALHOU ', m, c ? '' : x); if (!c) falhas.push(m) }
const S = (ms) => new Promise((r) => setTimeout(r, ms))
async function contexto(o = {}) {
  const c = await nav.newContext({ viewport: { width: 1360, height: 800 }, acceptDownloads: true, colorScheme: 'light', ...o })
  c.erros = []
  await c.grantPermissions(['clipboard-read', 'clipboard-write'])
  return c
}
async function pagina(c, url = '/') {
  const p = await c.newPage()
  p.on('pageerror', (e) => c.erros.push(e.message))
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && c.erros.push(m.text()))
  await p.goto(B + url); await p.locator('header').first().waitFor().catch(() => {}); await S(500)
  return p
}
const modelo = async (p, n) => { await p.getByRole('button', { name: n }).first().click(); await p.locator('[data-lousa]').waitFor(); await S(700) }
const nome = (p) => p.getByLabel('Nome do esquema')
const nomear = async (p, t) => { await nome(p).fill(t); await S(550) }
const situacao = (p, s) => p.locator(`[data-situacao="${s}"]`).waitFor({ timeout: 12000 }).then(() => true, () => false)
const lista = (p) => p.locator('aside li button[aria-current] span:first-child').allTextContents().then((l) => l.filter(Boolean))
async function login(p, quem) {
  await p.getByRole('button', { name: 'Entrar', exact: true }).click()
  await p.getByLabel('E-mail de teste').fill(`${quem}-${R}@exemplo.com`)
  await p.getByRole('dialog').getByRole('button', { name: 'Entrar', exact: true }).click()
  await p.getByRole('dialog', { name: 'Entrar' }).waitFor({ state: 'detached' }); await S(300)
}
const menu = async (p, item) => { await p.getByRole('button', { name: /^Conta de|Mais opções/ }).click(); await p.getByRole('button', { name: item }).click() }
const fim = (c, n) => ok(!c.erros.length, `sem erro no console (${n})`, c.erros.join(' | '))

async function semLogin() {
  const c = await contexto(); const p = await pagina(c)
  await p.screenshot({ path: OUT + 'inicio-claro.png' })
  await modelo(p, /Mapa com centro/); await nomear(p, 'Meu primeiro mapa')
  ok(await situacao(p, 'local'), 'sem login: diz que salvou neste navegador')
  await p.screenshot({ path: OUT + 'mapa-claro.png' })
  // edita e fecha na hora: a edição não pode se perder
  await nome(p).fill('Fechado na hora'); await p.close({ runBeforeUnload: false })
  let q = await pagina(c); ok((await lista(q))[0] === 'Fechado na hora', 'editar e fechar em seguida não perde', await lista(q))
  await nome(q).fill('Recarregado na hora'); await q.reload(); await S(700)
  ok((await lista(q))[0] === 'Recarregado na hora', 'editar e recarregar em seguida não perde', await lista(q))
  await q.getByRole('button', { name: /PNG/ }).click(); await q.getByAltText('Prévia da imagem').waitFor(); await S(300)
  await q.screenshot({ path: OUT + 'exportar.png' })
  const [d] = await Promise.all([q.waitForEvent('download'), q.getByRole('button', { name: 'Baixar PNG' }).click()])
  await d.saveAs(OUT + 'saida.png'); const b = readFileSync(OUT + 'saida.png')
  ok(b.readUInt32BE(0) === 0x89504e47 && b.readUInt32BE(16) > 1500 && b.length > 60000, 'PNG baixado', `${b.readUInt32BE(16)}x${b.readUInt32BE(20)} ${b.length}`)
  await S(300); await q.getByRole('button', { name: /PNG/ }).click(); await q.getByRole('button', { name: 'Copiar imagem' }).click(); await S(700)
  ok(await q.evaluate(async () => (await navigator.clipboard.read())[0].types.includes('image/png')), 'copiar imagem')
  await q.keyboard.press('Alt+n'); await S(200); ok(await q.getByRole('dialog', { name: 'Novo esquema' }).isVisible(), 'Alt+N abre os modelos'); await q.keyboard.press('Escape')
  // duas abas
  const z = await pagina(c); await nomear(z, 'Mudado na outra aba'); await S(500)
  ok((await nome(q).inputValue()) === 'Mudado na outra aba', 'a outra aba acompanha', await nome(q).inputValue())
  await z.locator('aside li').first().hover(); await z.getByLabel('Excluir esquema').click(); await S(600); await z.getByRole('button', { name: 'Excluir?' }).click(); await S(500)
  ok(await z.getByRole('heading', { level: 1 }).isVisible() && (await q.getByRole('heading', { level: 1 }).isVisible()), 'excluir volta ao início nas duas abas')
  const pub = await z.evaluate(async () => (await (await fetch('/api/index.php?r=eu')).json()).usuario); ok(pub === null, 'sem login nada foi para o servidor')
  fim(c, 'sem login'); await c.close()
}
async function comLogin() {
  const c = await contexto(); const p = await pagina(c)
  await modelo(p, /^Fluxo/); await nomear(p, 'Feito antes de entrar')
  await p.getByRole('button', { name: 'Entrar', exact: true }).click(); await S(500); await p.screenshot({ path: OUT + 'entrar.png' }); await p.keyboard.press('Escape'); await S(100)
  await login(p, 'ana'); await p.getByRole('dialog', { name: 'Levar para a sua conta?' }).waitFor()
  await p.screenshot({ path: OUT + 'levar.png' })
  await p.getByRole('button', { name: 'Levar para a conta' }).click()
  ok(await situacao(p, 'em-dia'), 'com login: salvo na conta')
  const c2 = await contexto(); const o = await pagina(c2); await login(o, 'ana'); ok(await situacao(o, 'em-dia'), 'segundo aparelho em dia')
  ok((await lista(o)).join() === 'Feito antes de entrar', 'o esquema levado aparece no outro aparelho', await lista(o))
  await o.locator('aside li button[aria-current]').first().click(); await S(500)
  // sem internet em um, edição no outro: conflito
  await c.setOffline(true); await nomear(p, 'Versão do trem'); ok(await situacao(p, 'sem-rede'), 'sem internet: avisa e guarda aqui')
  await p.screenshot({ path: OUT + 'sem-internet.png' })
  await nomear(o, 'Versão de casa'); await S(1800); ok(await situacao(o, 'em-dia'), 'o outro aparelho gravou')
  await c.setOffline(false); await S(2500); ok(await situacao(p, 'em-dia'), 'voltou a internet: em dia')
  const l = (await lista(p)).sort(); ok(l.length === 2 && l[0] === 'Versão de casa' && /Versão do trem \(outra versão, /.test(l[1]), 'conflito guarda as duas versões', l)
  ok(/Versão do trem/.test(await nome(p).inputValue()), 'quem editava continua na sua versão')
  await p.screenshot({ path: OUT + 'conflito.png' })
  // resposta perdida: o servidor gravou, mas o navegador não soube
  let perdeu = false
  await p.route('**/api/index.php?r=esquema/salvar', async (r) => { if (perdeu) return r.continue(); perdeu = true; await r.fetch(); await r.abort() })
  await nomear(p, 'Resposta perdida'); await S(8500); await p.unroute('**/api/index.php?r=esquema/salvar')
  ok(perdeu && (await situacao(p, 'em-dia')) && (await lista(p)).length === 2, 'resposta perdida não vira conflito', await lista(p))
  // sair no aparelho 1 com tudo salvo
  await menu(p, 'Sair'); await S(1500); ok((await lista(p)).length === 0, 'sair tira a cópia deste navegador')
  ok(await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('esquemas'); q.onsuccess = () => { const g = q.result.transaction('itens').objectStore('itens').count(); g.onsuccess = () => { q.result.close(); r(g.result === 0) } } })), 'e nada fica no banco do navegador')
  // sessão vencida no aparelho 2
  await c2.clearCookies(); await nomear(o, 'Depois de vencer'); await S(2500)
  ok(await o.getByRole('button', { name: 'Entre de novo para salvar na conta' }).isVisible(), 'sessão vencida: pede para entrar de novo')
  await o.reload(); await S(900); ok((await lista(o)).includes('Depois de vencer'), 'e não perde nada', await lista(o))
  await o.getByRole('button', { name: 'Entre de novo para salvar na conta' }).click()
  await o.getByLabel('E-mail de teste').fill(`ana-${R}@exemplo.com`); await o.getByRole('dialog').getByRole('button', { name: 'Entrar', exact: true }).click()
  ok(await situacao(o, 'em-dia'), 'entrou de novo e subiu')
  await login(p, 'ana'); await situacao(p, 'em-dia'); ok((await lista(p)).includes('Depois de vencer'), 'chegou no outro aparelho', await lista(p))
  // excluir num aparelho some no outro
  await o.locator('aside li').filter({ hasText: 'Depois de vencer' }).hover(); await o.locator('aside li').filter({ hasText: 'Depois de vencer' }).getByLabel('Excluir esquema').click(); await S(600); await o.getByRole('button', { name: 'Excluir?' }).click(); await S(2500)
  await p.reload(); await situacao(p, 'em-dia'); await S(300); ok(!(await lista(p)).includes('Depois de vencer'), 'excluído some no outro aparelho', await lista(p))
  // sair com coisa por enviar
  await p.locator('aside li button[aria-current]').first().click(); await S(400)
  await p.route('**/api/index.php?r=esquema/salvar', (r) => r.abort()); await nomear(p, 'Não subiu'); await menu(p, 'Sair')
  ok(await p.getByRole('dialog', { name: 'Sair sem salvar na conta?' }).waitFor({ timeout: 8000 }).then(() => true, () => false), 'sair com pendência avisa antes')
  await p.screenshot({ path: OUT + 'sair-pendente.png' }); await p.getByRole('button', { name: 'Continuar na conta' }).click(); await p.unroute('**/api/index.php?r=esquema/salvar')
  // outra pessoa no mesmo navegador
  await p.waitForTimeout(6000); await situacao(p, 'em-dia'); await menu(p, 'Sair'); await S(1200); await login(p, 'bia'); await situacao(p, 'em-dia'); ok((await lista(p)).length === 0, 'outra conta não vê os esquemas da primeira', await lista(p))
  // excluir a conta
  await menu(o, 'Excluir a conta…'); await o.getByLabel('Entendi que perco tudo da conta').check(); await o.screenshot({ path: OUT + 'excluir.png' }); await o.getByRole('button', { name: 'Excluir conta', exact: true }).click(); await S(1200)
  ok((await lista(o)).length === 0 && (await o.getByRole('button', { name: 'Entrar', exact: true }).isVisible()), 'excluir a conta limpa tudo')
  fim(c, 'aparelho 1'); fim(c2, 'aparelho 2'); await c.close(); await c2.close()
}
async function copias() {
  const c = await contexto({ colorScheme: 'dark' }); const p = await pagina(c); await p.screenshot({ path: OUT + 'inicio-escuro.png' })
  const base = { title: 'Do Lapidário', nos: [{ id: 'n1', tipo: 'cartao', x: 0, y: 0, w: 300, titulo: '<img src=x onerror=alert(1)>', texto: '- ok', cor: 'azul' }], fios: [], fundo: 'escuro' }
  writeFileSync(OUT + 'lap.json', JSON.stringify([{ id: 'l1', ...base }, { id: 'l1', ...base, title: 'Id repetido' }, { id: 'a/b', ...base, title: 'Id estranho' }]))
  const arq = p.getByLabel('Arquivo da cópia')
  await arq.setInputFiles(OUT + 'lap.json'); await S(900); ok((await lista(p)).length === 3, 'abre o esquemas.json do Lapidário', await lista(p))
  ok(await p.locator('.esq-ct').first().textContent() === '<img src=x onerror=alert(1)>', 'HTML no texto fica como texto')
  await p.screenshot({ path: OUT + 'lousa-escura.png' })
  const [d] = await Promise.all([p.waitForEvent('download'), menu(p, 'Baixar cópia de tudo')]); await d.saveAs(OUT + 'copia.json')
  await arq.setInputFiles(OUT + 'copia.json'); await S(700); ok((await lista(p)).length === 6, 'a cópia baixada abre de volta ao lado das atuais', (await lista(p)).length)
  writeFileSync(OUT + 'ruim.json', '{"a":1}'); await arq.setInputFiles(OUT + 'ruim.json'); await S(300); ok(await p.getByText('Não achei nenhum esquema neste arquivo.').isVisible(), 'arquivo errado avisa')
  await login(p, 'copia'); await p.getByRole('button', { name: 'Levar para a conta' }).click(); await S(500); ok(await situacao(p, 'em-dia'), 'os importados sobem para a conta')
  const n = await p.evaluate(async () => (await (await fetch('/api/index.php?r=esquemas', { headers: { 'X-Esquemas-Conta': JSON.parse(localStorage.getItem('esq.conta')).id } })).json()).esquemas.length); ok(n === 6, 'os 6 estão no servidor', n)
  fim(c, 'cópias'); await c.close()
}
async function celular() {
  const c = await contexto({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); const p = await pagina(c)
  await p.screenshot({ path: OUT + 'cel-inicio.png' }); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'celular: sem rolagem lateral no início')
  await modelo(p, /Mapa com centro/); await p.screenshot({ path: OUT + 'cel-mapa.png' })
  const t = () => p.locator('.esq-mundo').evaluate((e) => { const m = new DOMMatrix(getComputedStyle(e).transform); return { z: m.a, x: m.e, y: m.f } })
  const cdp = await c.newCDPSession(p); const toque = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) })
  let a = await t()
  await toque('touchStart', [[200, 600]]); for (let i = 1; i <= 5; i++) await toque('touchMove', [[200 + i * 8, 600 + i * 6]]); await toque('touchEnd', [])
  let b = await t(); ok(Math.abs(b.x - a.x - 40) < 3 && Math.abs(b.y - a.y - 30) < 3, 'um dedo no vazio move a lousa', JSON.stringify([a, b]))
  await toque('touchStart', [[180, 420]]); await toque('touchStart', [[180, 420], [260, 420]]); for (let i = 1; i <= 6; i++) await toque('touchMove', [[180 - i * 10, 420], [260 + i * 10, 420]]); await toque('touchEnd', [])
  a = await t(); ok(a.z / b.z > 2.2 && a.z / b.z < 2.8, 'pinça aproxima', a.z / b.z)
  await p.getByRole('button', { name: /Ver tudo/ }).click(); await S(300)
  const cx = await p.locator('.esq-cartao').nth(2).boundingBox(); await p.touchscreen.tap(cx.x + cx.width / 2, cx.y + cx.height / 2); await S(400)
  const bar = await p.getByRole('toolbar', { name: 'Seleção' }).boundingBox(); ok(bar && bar.x >= 0 && bar.x + bar.width <= 390 && bar.height < 60, 'barra da seleção cabe embaixo', JSON.stringify(bar))
  await p.screenshot({ path: OUT + 'cel-selecao.png' })
  const fer = await p.getByRole('toolbar', { name: 'Elementos' }).boundingBox(); ok(fer.y + fer.height <= bar.y, 'as duas barras não se cobrem', JSON.stringify([fer, bar]))
  const png = await p.getByRole('button', { name: /PNG/ }).boundingBox(); ok(png.x + png.width <= 390, 'botão PNG visível', JSON.stringify(png))
  await p.getByLabel('Meus esquemas').first().tap(); await S(400); await p.screenshot({ path: OUT + 'cel-lista.png' }); ok(await p.getByRole('button', { name: 'Fechar lista' }).isVisible(), 'lista em gaveta')
  await p.goto(B + '/privacidade'); await p.screenshot({ path: OUT + 'cel-privacidade.png' })
  fim(c, 'celular'); await c.close()
}
async function google() {
  const comId = (p) => p.route('**/api/index.php?r=eu', (r) => r.fulfill({ json: { usuario: null, google: '1-teste.apps.googleusercontent.com', ensaio: false } }))
  // o script de verdade, com um ID inventado: a CSP precisa deixar o botão aparecer
  const c = await contexto(); const p = await c.newPage(); const csp = []; p.on('console', (m) => /Content Security Policy/i.test(m.text()) && csp.push(m.text()))
  const pedidos = []; p.on('request', (r) => /google/.test(r.url()) && pedidos.push(r.url()))
  await comId(p); await p.goto(B); await S(800); ok(!pedidos.length, 'nada do Google antes de abrir o login', pedidos.join())
  await p.getByRole('button', { name: 'Entrar', exact: true }).click(); await S(4000)
  ok((await p.locator('[role=dialog] iframe').count()) > 0, 'o botão do Google aparece'); ok(!csp.length, 'sem bloqueio da CSP', csp.join(' | ').slice(0, 600)); await p.screenshot({ path: OUT + 'google.png' })
  // um Google de mentira devolve um token falso: o servidor recusa e a pessoa vê
  const q = await c.newPage(); await comId(q)
  await q.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.google={accounts:{id:{initialize(o){window.o=o},renderButton(e){const b=document.createElement("button");b.textContent="G";b.onclick=()=>o.callback({credential:"a.b.c"});e.append(b)}}}}' }))
  await q.goto(B); await q.getByRole('button', { name: 'Entrar', exact: true }).click(); await q.getByRole('button', { name: 'G', exact: true }).click()
  ok(await q.getByRole('alert').filter({ hasText: 'Login inválido' }).waitFor({ timeout: 5000 }).then(() => true, () => false), 'token falso: recusado com aviso'); ok(/^[a-f0-9]{64}$/.test(await q.evaluate(() => window.o.nonce)), 'o nonce do servidor vai no pedido')
  // sem ID configurado
  const s = await c.newPage(); await s.route('**/api/index.php?r=eu', (r) => r.fulfill({ json: { usuario: null, google: '', ensaio: false } })); await s.goto(B); await s.getByRole('button', { name: 'Entrar', exact: true }).click()
  ok(await s.getByText('ainda não está ligado').waitFor({ timeout: 5000 }).then(() => true, () => false), 'sem ID do cliente: avisa'); await c.close()
}
const quais = { semLogin, comLogin, copias, celular, google }
const so = process.argv.slice(2)
for (const x of await Promise.allSettled(Object.entries(quais).filter(([k]) => !so.length || so.includes(k)).map(([k, f]) => f().catch((e) => { throw new Error(`${k}: ${e.message.slice(0, 500)}`) })))) if (x.status === 'rejected') { falhas.push(x.reason.message); console.log(' QUEBROU ', x.reason.message) }
await nav.close()
console.log(falhas.length ? `${falhas.length} FALHAS` : 'APP OK')
process.exit(falhas.length ? 1 : 0)
