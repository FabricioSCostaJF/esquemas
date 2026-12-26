// Uso (celular, teclado, abas, contas, exclusão) e os achados da revisão de segurança (22/12/2026), contra o ensaio.  node testes/uso.mjs [caso…]
// O Playwright vem de fora do projeto: PLAYWRIGHT aponta para o index.mjs dele (ou instale `playwright`).
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright')
import { mkdirSync, writeFileSync } from 'node:fs'
import http from 'node:http'
const B = 'http://localhost:8097', OUT = new URL('../.tmp/fotos/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const R = Date.now().toString(36), nav = await chromium.launch(), falhas = []
const ok = (c, m, x = '') => { console.log(c ? ' ok ' : ' FALHOU ', m, c ? '' : JSON.stringify(x)); if (!c) falhas.push(m) }
const S = (ms) => new Promise((r) => setTimeout(r, ms))
const ctx = (o = {}) => nav.newContext({ viewport: { width: 1360, height: 800 }, colorScheme: 'light', ...o })
const cel = () => ctx({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
const abre = async (c) => { const p = await c.newPage(); await p.goto(B); await p.locator('header').waitFor(); await S(500); return p }
const modelo = async (p, n) => { await p.getByRole('button', { name: n }).first().click(); await p.locator('[data-lousa]').waitFor(); await S(700) }
const nome = (p) => p.getByLabel('Nome do esquema')
const nomear = async (p, t) => { await nome(p).fill(t); await S(550) }
const itens = (p) => p.locator('aside li button[aria-current] span:first-child').allTextContents().then((l) => l.filter(Boolean))
const situ = (p, s) => p.locator(`[data-situacao="${s}"]`).waitFor({ timeout: 12000 })
const vis = (l, t = 4000) => l.waitFor({ timeout: t }).then(() => true, () => false)
async function login(p, q, botao = 'Entrar') {
  await p.getByRole('button', { name: 'Entrar', exact: true }).click(); await p.getByLabel('E-mail de teste').fill(`${q}-${R}@exemplo.com`)
  await p.getByRole('dialog').getByRole('button', { name: botao, exact: true }).click(); await p.getByLabel('E-mail de teste').waitFor({ state: 'detached' }); await S(400)
}
const zoom = (p) => p.locator('.esq-mundo').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a)

const casos = {
  async excluir() {
    const c = await ctx(), p = await abre(c); await modelo(p, /^Fluxo/); await nomear(p, 'Precioso')
    await p.locator('aside li').first().hover(); await p.getByLabel('Excluir esquema').dblclick(); await S(300)
    ok((await itens(p)).includes('Precioso'), 'duplo clique na lixeira não apaga')
    await S(400); await p.getByRole('button', { name: 'Excluir?' }).click(); await S(300); ok(!(await itens(p)).length, 'confirmar apaga')
    await p.getByRole('button', { name: 'Desfazer', exact: true }).click(); await S(400); ok((await itens(p))[0] === 'Precioso' && (await nome(p).inputValue()) === 'Precioso', 'Desfazer traz de volta, aberto')
    await login(p, 'exc'); await p.getByRole('button', { name: 'Levar para a conta' }).click(); await situ(p, 'em-dia')
    await p.locator('aside li').first().hover(); await p.getByLabel('Excluir esquema').click(); await S(600); await p.getByRole('button', { name: 'Excluir?' }).click(); await S(3000)
    const noServidor = () => p.evaluate(async () => (await (await fetch('/api/index.php?r=esquemas', { headers: { 'X-Esquemas-Conta': JSON.parse(localStorage.getItem('esq.conta')).id } })).json()).esquemas.length)
    ok((await noServidor()) === 0, 'saiu do servidor'); await p.getByRole('button', { name: 'Desfazer', exact: true }).click(); await S(3000)
    ok((await noServidor()) === 1 && (await itens(p))[0] === 'Precioso', 'Desfazer depois de sair do servidor também volta')
  },
  async abas() {
    const c = await ctx(), a = await abre(c); await modelo(a, /^Fluxo/); await nomear(a, 'Um')
    const b = await abre(c); ok((await nome(b).inputValue()) === 'Um', 'aba nova abre no último'); await b.getByRole('button', { name: /Novo/ }).click(); await b.getByRole('dialog').getByRole('button', { name: /Em branco/ }).click(); await S(500); await nomear(b, 'Dois')
    ok((await nome(a).inputValue()) === 'Um', 'a outra aba fica no seu esquema', await nome(a).inputValue())
    await b.getByTitle('Página inicial').click(); await S(400); ok((await nome(a).inputValue()) === 'Um', 'nem o início a tira de lá')
    await a.reload(); await S(700); ok((await nome(a).inputValue()) === 'Um', 'recarregar mantém o da aba')
  },
  async celular() {
    const c = await cel(), p = await abre(c); await modelo(p, /Mapa com centro/)
    ok((await zoom(p)) >= 0.59, 'mapa abre legível', await zoom(p)); await p.screenshot({ path: OUT + 'uso-cel-mapa.png' })
    ok(await p.getByText('Só aqui', { exact: true }).isVisible(), 'diz onde está salvo'); await p.locator('[data-situacao]').tap(); ok(await vis(p.getByText(/limpar os dados do navegador/)), 'toque explica')
    const cdp = await c.newCDPSession(p), pos = () => p.locator('[data-no].esq-centro').evaluate((e) => [parseFloat(e.style.left), Math.round(e.getBoundingClientRect().x)])
    const arrasta = async () => { const b = await p.locator('[data-no].esq-centro').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); for (const d of [10, 25, 40]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + d, y }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await S(250) }
    let a = await pos(); await arrasta(); let d = await pos(); ok(d[0] === a[0] && d[1] > a[1] + 20 && !(await p.locator('[data-marca]').count()), 'arrastar um cartão não selecionado move só a lousa', [a, d])
    await p.locator('[data-no].esq-centro').tap(); await S(300)
    a = await pos(); await arrasta(); d = await pos(); ok(d[0] > a[0], 'selecionado, o dedo move o elemento', [a, d])
    const cabe = async (n) => { const b = await p.getByRole('button', { name: n }).boundingBox(); return !!b && b.x >= 0 && b.x + b.width <= 390 }
    ok((await cabe('Editar o texto (Enter)')) && (await cabe('Apagar (Del)')) && (await cabe('Duplicar (Ctrl+D)')), 'Editar, Apagar e Duplicar à vista'); await p.screenshot({ path: OUT + 'uso-cel-sel.png' })
    await p.getByRole('button', { name: 'Editar o texto (Enter)' }).tap(); await S(400)
    const t = await p.locator('.esq-campo').nth(1).boundingBox(); ok((await zoom(p)) >= 0.7 && t.x >= 0 && t.x + t.width <= 392 && t.y > 100 && t.y < 420, 'escrever aproxima e fica acima do teclado', { z: await zoom(p), t }); await p.screenshot({ path: OUT + 'uso-cel-edita.png' })
  },
  async contas() {
    const c = await ctx(), p = await abre(c); await modelo(p, /^Fluxo/); await nomear(p, 'Antes'); await login(p, 'um')
    await p.getByRole('button', { name: 'Deixar só neste navegador' }).click(); ok(await vis(p.getByText(/Continuam neste navegador/)), 'deixar: diz onde ficou')
    await situ(p, 'em-dia'); await p.getByRole('button', { name: /Trazer 1 esquema/ }).click(); await S(800); ok((await itens(p)).join() === 'Antes', 'Trazer está na lista e funciona', await itens(p))
    await situ(p, 'em-dia'); await c.clearCookies(); await nomear(p, 'Pendente'); await p.getByRole('button', { name: 'Entre de novo para salvar na conta' }).click({ timeout: 8000 })
    ok(await vis(p.getByText(new RegExp(`entrar com um-${R}@`))), 'acesso vencido diz com qual e-mail entrar'); await p.keyboard.press('Escape')
    await login(p, 'dois'); ok(await vis(p.getByText(new RegExp(`Um esquema de um-${R}@exemplo.com ainda não tinha ido`))), 'outra conta: avisa do pendente'); await p.screenshot({ path: OUT + 'uso-outra-conta.png' })
  },
  async teclado() {
    const c = await ctx({ colorScheme: 'dark' }), p = await abre(c); const er = []; p.on('pageerror', (e) => er.push(e.message)); await modelo(p, /Em branco/)
    const n = () => p.locator('[data-no]').count()
    await p.locator('[data-lousa]').focus(); await p.keyboard.press('c'); await p.keyboard.press('Enter'); await p.keyboard.type('Teclado'); await S(200)
    const cor = await p.locator('.esq-campo').first().evaluate((e) => getComputedStyle(e).backgroundColor); ok(/0\.13/.test(cor), 'tema escuro: escrever não deixa tarja preta', cor); await p.screenshot({ path: OUT + 'uso-escuro-edita.png' })
    await p.keyboard.press('Escape'); ok((await n()) === 1, 'cria só com o teclado', await n())
    await p.getByRole('button', { name: /PNG/ }).focus(); await p.keyboard.press('Tab'); await S(200); ok((await n()) === 1, 'Tab num botão anda, não cria')
    await p.getByRole('button', { name: 'Usar tema claro' }).focus(); await p.keyboard.press('Space'); await S(200); ok(await p.getByRole('button', { name: 'Usar tema escuro' }).isVisible(), 'Espaço aciona botão')
    await p.locator('[data-lousa]').focus(); await p.keyboard.press('Escape'); await p.keyboard.press('.'); ok((await p.locator('[data-marca]').count()) === 1, 'ponto seleciona'); await p.keyboard.press('Tab'); await S(300); await p.keyboard.press('Escape'); ok((await n()) === 2, 'Tab na lousa cria ramo', await n())
    ok((await p.locator('main h1').count()) === 1, 'tem main e título'); ok(!er.length, 'sem erros', er)
  },
  async hostil() {
    const c = await ctx(), p = await abre(c); await modelo(p, /^Fluxo/); await nomear(p, 'Meu')
    writeFileSync(OUT + 'bomba.json', JSON.stringify([{ id: 'bomba', nos: Array(140000).fill({}), fios: [] }])); await p.getByLabel('Arquivo da cópia').setInputFiles(OUT + 'bomba.json')
    ok(await vis(p.getByText(/elementos demais/)), 'arquivo exagerado é recusado'); ok((await itens(p)).join() === 'Meu', 'e nada muda')
    await p.getByTitle('Página inicial').click(); await p.evaluate(() => { const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight'); Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { get() { if (this.dataset.no) throw new Error('quebra'); return d.get.call(this) } }) })
    await p.locator('aside li button').first().click(); ok(await vis(p.getByText('Este esquema não abriu')), 'tela que quebra mostra saída'); await p.screenshot({ path: OUT + 'uso-socorro.png' })
    await p.getByRole('button', { name: 'Voltar ao início' }).click(); await S(900); ok((await itens(p)).join() === 'Meu' && (await p.getByText('Comece por aqui').isVisible()), 'e volta ao início com tudo lá')
  },
  async escrita() {
    for (const [c, alto] of [[await ctx(), 800], [await cel(), 844]]) {
      const p = await abre(c); await modelo(p, /Em branco/); await p.locator('[data-lousa]').focus(); await p.keyboard.press('n'); await p.mouse.click(alto === 800 ? 800 : 250, 600)
      for (let i = 0; i < 40; i++) { await p.keyboard.type('linha ' + i); await p.keyboard.press('Shift+Enter') } await S(300)
      const m = () => p.evaluate(() => { const q = document.querySelector('[data-lousa]'), b = document.querySelector('[role=toolbar][aria-label=Elementos]').getBoundingClientRect(); return { s: q.scrollTop, y: b.top - q.getBoundingClientRect().top } })
      let v = await m(); ok(v.s === 0, `texto longo não desloca a lousa (${alto})`, v); await p.keyboard.press('Escape'); await S(200); v = await m(); ok(v.s === 0 && v.y >= 0, `barra no lugar (${alto})`, v); await p.screenshot({ path: OUT + `uso-longo-${alto}.png` }); await c.close()
    }
  },
  async aparelhos() {
    const c1 = await ctx(), c2 = await ctx(), a = await abre(c1); await login(a, 'dois-ap'); await modelo(a, /Mapa com centro/); await nomear(a, 'Junto'); await situ(a, 'em-dia')
    const b = await abre(c2); await login(b, 'dois-ap'); await situ(b, 'em-dia'); await b.locator('aside li button').first().click(); await S(500)
    await b.getByRole('button', { name: 'Aproximar (Ctrl + roda)' }).first().click().catch(() => {}); await S(200); const z = await b.locator('.esq-mundo').evaluate((e) => e.style.transform)
    await nomear(a, 'Junto 2'); await S(2500); await b.evaluate(() => window.dispatchEvent(new Event('online'))); ok(await vis(b.getByText(/mudou em outro aparelho e foi atualizado/), 8000), 'mudança de fora avisa')
    ok((await nome(b).inputValue()) === 'Junto 2' && (await b.locator('.esq-mundo').evaluate((e) => e.style.transform)) === z, 'e a vista não sai do lugar')
    await c2.setOffline(true); await nomear(a, 'Junto 3'); await S(2500)
    await b.locator('[data-lousa]').focus(); await b.keyboard.press('.'); await b.keyboard.press('Enter'); await b.keyboard.press('Control+End'); await b.keyboard.type(' começo'); await S(600); await c2.setOffline(false); await b.keyboard.type(' palavras escritas sem parar durante o conflito', { delay: 90 })
    ok((await b.evaluate(() => document.activeElement.value ?? '')).endsWith('sem parar durante o conflito'), 'conflito no meio da escrita: o campo segue aberto', await b.evaluate(() => document.activeElement.value ?? document.activeElement.tagName))
    await b.keyboard.press('Escape'); const duas = await b.locator('aside li').nth(1).waitFor({ timeout: 9000 }).then(() => true, () => false); ok(duas && (await b.locator('[data-no]').allTextContents()).join().includes('sem parar durante o conflito'), 'depois ficam as duas versões, com o texto', await itens(b))
  },
  async reparos() {
    const c = await ctx({ permissions: ['clipboard-read', 'clipboard-write'] }), p = await abre(c); await modelo(p, /Em branco/); const q = await p.locator('[data-lousa]').boundingBox()
    const por = async (t, x, y) => { await p.locator('[data-lousa]').focus(); await p.keyboard.press(t); await p.mouse.click(q.x + x, q.y + y); await p.keyboard.press('Escape'); await S(150) }
    const ta = 'a'
    await por(ta, 400, 250); await por('n', 400, 260); await por('n', 850, 520)
    const pos = () => p.locator('[data-no]').evaluateAll((l) => l.map((e) => parseFloat(e.style.top))); const a = await pos()
    await p.locator('[data-lousa]').focus(); await p.keyboard.press('Escape'); await p.keyboard.press('.'); const area = await p.locator('[data-no]').first().getAttribute('data-no')
    await p.keyboard.press('Shift+Comma'); await S(150); ok((await p.locator('[data-marca]').count()) === 2, 'Shift soma à seleção pelo teclado')
    await p.getByRole('button', { name: 'Alinhar à base' }).click(); await S(200); const d = await pos(); ok(!!area && d[0] !== a[0] && Math.abs((d[1] - a[1]) - (d[0] - a[0])) < 1.5, 'alinhar uma área leva o conteúdo', [a, d])
    await p.locator('[data-lousa]').focus(); await p.keyboard.press('Escape'); await p.keyboard.press('.'); await p.keyboard.press('.'); await p.keyboard.press('l'); await p.keyboard.press('.'); await p.keyboard.press('Enter'); await S(200); ok((await p.locator('[data-fio]').count()) > 0, 'L e Enter ligam dois pelo teclado')
    await p.keyboard.press('Escape'); await p.evaluate(() => navigator.clipboard.writeText('palavra '.repeat(900))); await p.locator('[data-lousa]').focus(); await p.keyboard.press('Control+v'); await S(300); ok((await p.locator('[data-no]').last().textContent()).length > 7000, 'colar texto grande não corta')
    await nomear(p, 'Alfa'); await p.getByRole('button', { name: /Novo/ }).focus(); await p.keyboard.press('Enter'); await S(200); await p.getByRole('dialog').getByRole('button', { name: /Em branco/ }).focus(); await p.keyboard.press('Enter'); await S(500); await p.keyboard.press('n'); await p.keyboard.press('Enter'); await S(200); ok((await p.locator('[data-no]').count()) === 1, 'Novo pelo teclado já começa na lousa'); await p.keyboard.press('Escape'); await nomear(p, 'Beta')
    await p.goBack(); await S(300); ok((await nome(p).inputValue()) === 'Alfa', 'Voltar do navegador volta ao esquema anterior')
    for (const n of ['Alfa', 'Beta']) { const l = p.locator('aside li').filter({ hasText: n }); await l.hover(); await l.getByLabel('Excluir esquema').click(); await S(600); await p.getByRole('button', { name: 'Excluir?' }).click(); await S(200) }
    ok((await p.getByRole('button', { name: 'Desfazer', exact: true }).count()) === 2, 'duas exclusões, dois Desfazer'); await p.getByRole('button', { name: 'Desfazer', exact: true }).first().click(); await S(300); await p.getByRole('button', { name: 'Desfazer', exact: true }).first().click(); await S(300); ok((await itens(p)).sort().join() === 'Alfa,Beta', 'e as duas voltam', await itens(p))
    const z = await abre(c); await login(p, 'abas'); await S(1500); await p.getByRole('button', { name: 'Levar para a conta' }).click(); await S(1500); ok(!(await z.getByText('Levar para a sua conta?').isVisible()) && !(await z.getByRole('button', { name: /^Trazer/ }).count()), 'levou numa aba: a outra para de perguntar')
  },
  async toqueVarios() {
    const c = await cel(), p = await abre(c); await modelo(p, /Mapa com centro/); await p.locator('[data-no].esq-centro').tap(); await S(200); await p.getByRole('button', { name: 'Somar outros à seleção' }).tap()
    await p.getByRole('button', { name: 'Ver tudo (Shift+1)' }).first().tap().catch(() => {}); await S(300); const b = await p.locator('[data-no]:not(.esq-centro)').last().boundingBox(); await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await S(250); ok((await p.locator('[data-marca]').count()) === 2, 'celular: seleciona vários', await p.locator('[data-marca]').count()); await p.screenshot({ path: OUT + 'uso-cel-varios.png' })
  },
  async ressalvas() {
    const c = await cel(), p = await abre(c); await modelo(p, /Mapa com centro/); await nomear(p, 'Um'); await p.getByRole('button', { name: 'Ver tudo (Shift+1)' }).tap(); await S(300)
    const n = await p.locator('[data-no]').count(), cart = p.locator('[data-no].esq-cartao'), q = (await cart.count()) ? cart : p.locator('[data-no]:not(.esq-centro)')
    const toca = async (i) => { const b = await q.nth(i).boundingBox(); await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await S(250) }
    await toca(2); await p.getByRole('button', { name: 'Somar outros à seleção' }).tap(); ok(!(await p.locator('[data-ancora]').count()), 'somando: os + saem da frente'); await toca(3)
    ok((await p.locator('[data-marca]').count()) === 2 && (await p.locator('[data-no]').count()) === n, 'somar com o mapa inteiro não cria cartão', await p.locator('[data-no]').count())
    for (const t of ['Dois', 'Três']) { await p.getByRole('button', { name: /Novo/ }).first().tap(); await p.getByRole('dialog').getByRole('button', { name: /Em branco/ }).tap(); await S(400); await nomear(p, t) }
    await p.getByRole('button', { name: 'Meus esquemas' }).tap(); await S(300); const lista = p.locator('.surge aside, aside.surge'); ok(await lista.isVisible(), 'lista aberta')
    await p.goBack(); await S(300); ok(!(await lista.isVisible()) && (await nome(p).inputValue()) === 'Três', 'Voltar fecha a lista primeiro'); await p.goBack(); await S(300); ok((await nome(p).inputValue()) === 'Dois', 'o seguinte volta um esquema', await nome(p).inputValue())
    await p.getByRole('button', { name: 'Meus esquemas' }).tap(); await S(200)
    for (const t of ['Dois', 'Três']) { await lista.locator('li').filter({ hasText: t }).getByLabel('Excluir esquema').tap(); await S(600); await p.getByRole('button', { name: 'Excluir?' }).tap(); await S(150) }
    await lista.locator('li button').first().tap(); await S(400); await p.locator('[data-no].esq-centro').tap(); await S(300)
    const sb = await p.locator('[role=toolbar][aria-label="Seleção"]').boundingBox(), av = await p.getByRole('button', { name: 'Desfazer', exact: true }).evaluateAll((l) => l.map((e) => e.parentElement.getBoundingClientRect().bottom)); ok(av.length === 2 && av.every((y) => y <= sb.y), 'dois avisos não cobrem a barra da seleção', { sb, av }); await p.screenshot({ path: OUT + 'uso-cel-avisos.png' })
    const d = await ctx(), m = await abre(d); await login(m, 'menu'); await S(800); await m.locator('[data-conta]').focus(); await m.keyboard.press('Enter'); await m.keyboard.press('Tab'); const foco = () => m.evaluate(() => document.activeElement.textContent.trim()); const f = await foco()
    await m.evaluate(() => window.dispatchEvent(new Event('online'))); await S(1500); ok(!!f && (await foco()) === f, 'o menu da conta guarda o foco ao sincronizar', [f, await foco()])
  },
  async servidor() {
    const pede = (h, path = '/', metodo = 'GET', corpo) => new Promise((k) => { const q = http.request({ host: 'localhost', port: 8097, path, method: metodo, headers: h }, (r) => (r.resume(), k(r))); q.end(corpo) })
    for (const h of ['evil.com:80', 'esquemas.fabriciojf.net:80']) { const r = await pede({ host: h }); ok(r.statusCode === 301 && r.headers.location.startsWith('https://esquemas.fabriciojf.net/'), `Host ${h} vai para o endereço certo`, r.statusCode) }
    let r = await pede({}, '/api/index.php?r=eu'); ok(r.statusCode === 200 && !r.headers['x-powered-by'], 'não mostra a versão do PHP', r.headers)
    const g = '[' + '{"a":0},'.repeat(500000) + '0]'; r = await pede({ 'content-type': 'application/json', 'x-esquemas': '1', 'content-length': g.length }, '/api/index.php?r=login/google', 'POST', g); ok(r.statusCode === 413, 'login com corpo enorme 413', r.statusCode)
    const x = await fetch(B + '/nao-existe'); ok(x.status === 404 && /Página não encontrada/.test(await x.text()), 'endereço inexistente tem página própria')
  },
}
const so = process.argv.slice(2)
await Promise.all(Object.entries(casos).filter(([k]) => !so.length || so.includes(k)).map(([k, f]) => f().catch((e) => { falhas.push(k); console.log(' QUEBROU ', k, e.message.slice(0, 400)) })))
await nav.close(); console.log(falhas.length ? `${falhas.length} FALHAS` : 'USO OK'); process.exit(falhas.length ? 1 : 0)
