// A API no ensaio (http://localhost:8097).  node testes/api.mjs
const B = 'http://localhost:8097'
let ruim = 0
const ok = (c, m, x = '') => { console.log(c ? ' ok ' : ' FALHOU ', m, c ? '' : JSON.stringify(x)); if (!c) ruim++ }
const R = Date.now().toString(36)
function cliente() {
  const jar = {}
  const f = async (rota, corpo, h = {}, metodo) => {
    const r = await fetch(`${B}/api/index.php?r=${rota}`, { method: metodo ?? (corpo === undefined ? 'GET' : 'POST'), headers: { cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '), ...(corpo !== undefined && { 'content-type': 'application/json', 'x-esquemas': '1' }), ...(f.conta && { 'x-esquemas-conta': f.conta }), ...h }, body: corpo === undefined ? undefined : typeof corpo === 'string' ? corpo : JSON.stringify(corpo) })
    for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); if (/expires=Thu, 01.Jan.1970/i.test(c) || !v || v === 'deleted') delete jar[k]; else jar[k] = v }
    f.cookies = r.headers.getSetCookie()
    return { s: r.status, d: await r.json().catch(() => null) }
  }
  f.jar = jar
  return f
}
const entrar = async (n) => { const c = cliente(); const r = await c('login/ensaio', { email: `${n}-${R}@exemplo.com` }); ok(r.s === 200, `login ${n}`, r); c.conta = r.d.usuario?.id; return c }
const doc = (id, t = 't', extra = {}) => JSON.stringify({ id, title: t, nos: [], fios: [], ...extra })

const a = await entrar('a')
ok(a.cookies.some((c) => /^esq_sessao=/.test(c) && /httponly/i.test(c) && /samesite=lax/i.test(c)), 'cookie HttpOnly e SameSite', a.cookies)
const b = await entrar('b')
let r
await Promise.all([
  (async () => {
    r = await a('esquema/salvar', { id: 'x1', rev: 0, dados: doc('x1', 'da A') }); ok(r.s === 200 && r.d.rev === 1, 'A cria', r)
    for (const [q, corpo] of [['esquemas'], ['esquema&id=x1'], ['esquema/salvar', { id: 'x9', rev: 0, dados: doc('x9') }], ['esquema/excluir', { id: 'x1', rev: 1 }], ['conta/excluir', { confirmo: true }]]) for (const de of [a.conta, '']) { r = await b(q, corpo, { 'x-esquemas-conta': de }); ok(r.s === 401 && r.d.outraConta === true, `aba de outra conta não passa: ${q}`, r) }
    r = await b('esquema&id=x1'); ok(r.s === 404, 'B não lê o esquema da A', r)
    r = await b('esquemas'); ok(!r.d.esquemas.some((e) => e.id === 'x1'), 'B não vê na lista', r)
    r = await b('esquema/salvar', { id: 'x1', rev: 1, dados: doc('x1', 'invasão') }); ok(r.s === 409 && r.d.dados === null, 'B não grava por cima (nem recebe o conteúdo)', r)
    r = await b('esquema/excluir', { id: 'x1', rev: 1 }); const v = await a('esquema&id=x1'); ok(v.s === 200 && JSON.parse(v.d.dados).title === 'da A', 'B não exclui o da A', v)
    r = await a('esquema/salvar', { id: 'x1', rev: 0, dados: doc('x1', 'velha') }); ok(r.s === 409 && r.d.rev === 1 && r.d.dados.includes('da A'), 'versão velha dá 409 com a atual', r)
    const dupla = await Promise.all([1, 2, 3, 4].map((i) => a('esquema/salvar', { id: 'x1', rev: 1, dados: doc('x1', 'corrida' + i) })))
    ok(dupla.filter((x) => x.s === 200).length === 1, 'quatro gravações ao mesmo tempo: só uma vence', dupla.map((x) => x.s))
    r = await a('esquema/excluir', { id: 'x1', rev: 1 }); ok(r.s === 409, 'não exclui versão que não conhece', r)
  })(),
  (async () => {
    const n = cliente()
    for (const x of ['esquemas', 'esquema&id=x1']) ok((await n(x)).s === 401, `sem login: ${x} 401`)
    ok((await n('esquema/salvar', { id: 'q', rev: 0, dados: doc('q') })).s === 401, 'sem login não grava')
    n.jar.esq_sessao = 'f'.repeat(64); ok((await n('esquemas')).s === 401, 'sessão inventada 401')
    n.jar.esq_sessao = "' OR 1=1"; ok((await n('esquemas')).s === 401, 'cookie malformado 401')
    ok((await cliente()('login/google', { credential: 'a.b.c' })).s === 401, 'token falso 401')
  })(),
  (async () => {
    const c = await entrar('csrf')
    const s = { id: 'q', rev: 0, dados: doc('q') }
    ok((await c('esquema/salvar', s, { 'x-esquemas': '' })).s === 403, 'sem o cabeçalho próprio 403')
    ok((await c('esquema/salvar', s, { origin: 'https://mal.com' })).s === 403, 'de outra origem 403')
    ok((await c('esquema/salvar', JSON.stringify(s), { 'content-type': 'text/plain' })).s === 403, 'sem JSON 403')
    ok((await c('esquema/salvar&id=q&rev=0')).s === 405, 'gravar por GET 405')
    ok((await c('sair')).s === 405, 'sair por GET 405')
  })(),
  (async () => {
    const c = await entrar('ruins')
    const m = async (d, s, n) => { const x = await c('esquema/salvar', d); ok(x.s === s, n, x) }
    await m({ id: '../x', rev: 0, dados: doc('../x') }, 422, 'id com barra 422')
    await m({ id: 'z', rev: 0, dados: doc('outro') }, 422, 'id diferente do conteúdo 422')
    await m({ id: 'z', rev: -1, dados: doc('z') }, 422, 'rev negativa 422')
    await m({ id: 'z', rev: 0, dados: { id: 'z' } }, 422, 'dados sem ser texto 422')
    await m({ id: 'z', rev: 0, dados: doc('z', 'x'.repeat(2 * 1024 * 1024)) }, 413, 'mais de 2 MB 413')
    await m({ id: 'z', rev: 0, dados: doc('z', 't', { nos: Array(5001).fill(1) }) }, 413, 'elementos demais 413')
    await m('{quebrado', 400, 'JSON quebrado 400')
    await m({ id: 'z', rev: 0, dados: doc('z', 'ação “ç” 🎯') }, 200, 'acento e emoji entram')
    ok(JSON.parse((await c('esquema&id=z')).d.dados).title === 'ação “ç” 🎯', 'e voltam iguais')
  })(),
  (async () => {
    const c = await entrar('cota')
    const s = []
    for (let i = 0; i < 201; i += 20) s.push(...(await Promise.all(Array.from({ length: Math.min(20, 201 - i) }, (_, k) => c('esquema/salvar', { id: `c${i + k}`, rev: 0, dados: doc(`c${i + k}`) })))))
    ok(s.filter((x) => x.s === 200).length === 200 && s.filter((x) => x.s === 413).length === 1, 'o 201º esquema é recusado', s.map((x) => x.s).filter((x) => x !== 200))
    const velho = { ...c.jar }
    ok((await c('conta/excluir', {})).s === 422, 'excluir conta pede confirmação')
    ok((await c('conta/excluir', { confirmo: true })).s === 200, 'exclui a conta')
    Object.assign(c.jar, velho); ok((await c('esquemas')).s === 401, 'a sessão morre com a conta')
    const d = await entrar('cota'); ok((await d('esquemas')).d.esquemas.length === 0, 'nada sobrou da conta excluída')
  })(),
  (async () => {
    const c = await entrar('sai'); const velho = { ...c.jar }
    await c('sair', {}); Object.assign(c.jar, velho); ok((await c('esquemas')).s === 401, 'cookie antigo não vale depois de sair')
  })(),
  (async () => {
    const c = await entrar('frear')
    let ult = 0
    for (let i = 0; i < 920 && ult !== 429; i += 40) for (const x of await Promise.all(Array.from({ length: 40 }, () => c('esquema/excluir', { id: 'nada', rev: 0 })))) if (x.s === 429) ult = 429
    ok(ult === 429, 'gravação em excesso 429', ult)
    ok((await a('esquemas')).s === 200, 'o freio é por conta')
  })(),
  ...[['/lib/base.php', 403], ['/lib/migrar.php', 403], ['/lib/', 403], ['/privacidade', 200], ['/termos', 200], ['/api/', 403], ['/ensaio/entrar.php', 404]].map(async ([p, s]) => { const x = await fetch(B + p); ok(x.status === s, `${p} ${s}`, x.status) }),
])
console.log(ruim ? `${ruim} FALHAS` : 'API OK')
process.exit(ruim ? 1 : 0)
