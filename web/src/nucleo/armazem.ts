// O armazém dos esquemas. Toda edição grava primeiro neste navegador; com login, vai depois para a conta.
//
// - Cada esquema tem `rev` (versão do servidor de que partiu). Gravar com `rev` velha dá 409: o servidor devolve a
//   versão dele e ficam as duas (a daqui vira um esquema novo). Nada é sobrescrito em silêncio.
// - Sem internet ou com a sessão vencida, o que falta enviar fica marcado (`sujo`) e segue depois.
// - Entre abas: o IndexedDB é a verdade, um BroadcastChannel avisa e uma trava deixa só uma aba sincronizar por vez.
import { useSyncExternalStore } from 'react'
import { MAX_FIOS, MAX_NOS, normalizar, type Esquema } from '../modulos/esquemas/tipos'
import { ApiErro, api, type Conta } from './api'
import { avisar, limparAvisos } from './aviso'
import { atualizar, gravar, lerDono, temBanco, tirarSobras, type Reg } from './banco'
import { descarregarTudo } from './saida'
import { uid } from './util'

export type Nuvem = 'local' | 'enviando' | 'em-dia' | 'sem-rede' | 'expirada' | 'erro'
interface Estado {
  pronto: boolean
  conta: Conta | null
  itens: Esquema[]
  gravando: boolean
  nuvem: Nuvem
  erro: string | null
  /** Sobe quando o conteúdo mudou por fora (outra aba, outro aparelho): a lousa aberta recarrega. */
  versoes: Record<string, number>
  /** Esquemas feitos sem login, esperando ir para a conta. */
  anonimos: number
  google: string
  /** false: o site roda sem contas (sem banco); some o "Entrar". */
  contas: boolean
  ensaio: boolean
}

const ANON = 'anon'
const CHAVE_CONTA = 'esq.conta'
let est: Estado = { pronto: false, conta: null, itens: [], gravando: false, nuvem: 'local', erro: null, versoes: {}, anonimos: 0, google: '', ensaio: false, contas: true }
let regs = new Map<string, Reg>()
/** Sobe a cada troca de conta: resposta de rede que chega depois é ignorada. */
let geracao = 0
let fila: Promise<unknown> = Promise.resolve()
const escrevendo = new Map<string, number>()
const recusas = new Map<string, { v: string; msg: string }>()
/** O último texto enviado sem resposta: se o servidor já o tem, não é conflito. */
const semResposta = new Map<string, string>()
/** Conflito que chegou no meio da escrita: resolve quando a pessoa parar. */
const adiados = new Set<string>()
/** Saíram da conta em outra aba: nada mais desta aba é guardado. */
let descartar = false
const ouvintes = new Set<() => void>()
const canal = 'BroadcastChannel' in window ? new BroadcastChannel('esquemas') : null

const donoDe = (c: Conta | null) => (c ? `u${c.id}` : ANON)
const dono = () => donoDe(est.conta)
const texto = (e: unknown) => (e instanceof Error ? e.message : String(e))
const agora = () => new Date().toISOString()
const idBom = (id: string) => /^[\w-]{1,80}$/.test(id)

function publicar(p: Partial<Estado> = {}) {
  est = { ...est, ...p }
  ouvintes.forEach((f) => f())
}
const publicarItens = (p: Partial<Estado> = {}) => publicar({ itens: [...regs.values()].filter((r) => !r.excluido).map((r) => r.dados), ...p })
const subirVersao = (ids: string[]) => {
  const versoes = { ...est.versoes }
  for (const id of ids) versoes[id] = (versoes[id] ?? 0) + 1
  return versoes
}

export function useArmazem() {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => est,
  )
}

// ---- gravação neste navegador ------------------------------------------------
function enfileirar(ids: string[], fn: () => Promise<unknown>) {
  ids.forEach((id) => escrevendo.set(id, (escrevendo.get(id) ?? 0) + 1))
  publicar({ gravando: true })
  const d = dono()
  const p = fila.then(fn).then(
    () => canal?.postMessage({ t: 'mudou', dono: d }),
    (e) => publicar({ erro: `Não consegui guardar neste navegador: ${texto(e)}. Baixe uma cópia para não perder.` }),
  )
  fila = p.then(() => {
    ids.forEach((id) => {
      const n = (escrevendo.get(id) ?? 1) - 1
      if (n) escrevendo.set(id, n)
      else escrevendo.delete(id)
    })
    if (!escrevendo.size) publicar({ gravando: false })
  })
  return fila
}
function guardar(novos: Reg[], tirar: Reg[] = []) {
  if (descartar) return fila
  novos.forEach((r) => regs.set(r.id, r))
  tirar.forEach((r) => regs.delete(r.id))
  return enfileirar([...novos, ...tirar].map((r) => r.id), () => gravar(novos, tirar.map((r) => r.chave)))
}
const regNovo = (e: Esquema, d = dono()): Reg => ({ chave: `${d}|${e.id}`, dono: d, id: e.id, dados: e, rev: 0, v: uid(), sujo: d !== ANON, excluido: false })

export function criar(l: Esquema[]) {
  void guardar(l.map((e) => regNovo(e)))
  publicarItens()
  agendar()
  void navigator.storage?.persist?.().catch(() => false)
}
/** Só mexe no que ainda existe: a última gravação de uma lousa excluída não a traz de volta. */
export function salvar(e: Esquema) {
  const r = regs.get(e.id)
  if (!r || r.excluido) return
  void guardar([{ ...r, dados: { ...e, updatedAt: agora() }, v: uid(), sujo: r.dono !== ANON }])
  publicarItens()
  agendar()
}
export function excluir(id: string) {
  const r = regs.get(id)
  if (!r) return
  if (r.dono === ANON) void guardar([], [r])
  else void guardar([{ ...r, excluido: true, sujo: true, v: uid() }])
  publicarItens()
  agendar()
}

/** O "Desfazer" da exclusão, tenha ela chegado ao servidor ou não. */
export function restaurar(e: Esquema) {
  const r = regs.get(e.id)
  if (!r) return criar([e])
  void guardar([{ ...r, excluido: false, sujo: r.dono !== ANON, v: uid() }])
  publicarItens()
  agendar()
}

// ---- saída da página: o IndexedDB é assíncrono e pode não terminar. O que ainda está sendo gravado vai também, na
// hora, para o localStorage, e entra na próxima abertura.
const URGENTE = 'esq.urgente'
function urgente() {
  if (descartar) return
  descarregarTudo()
  if (!escrevendo.size) return
  try {
    localStorage.setItem(URGENTE, JSON.stringify([...escrevendo.keys()].map((id) => regs.get(id) ?? { chave: `${dono()}|${id}`, tirar: true })))
    void fila.then(() => !escrevendo.size && localStorage.removeItem(URGENTE))
  } catch {
    /* não coube: resta o IndexedDB */
  }
}
async function recuperarUrgente() {
  const t = localStorage.getItem(URGENTE)
  if (!t) return
  const l = JSON.parse(t) as (Reg & { tirar?: boolean })[]
  const tem = new Map((await Promise.all([...new Set(l.map((r) => r.chave.split('|')[0]))].map(lerDono))).flat().map((r) => [r.chave, r]))
  // Outra aba pode ter gravado depois: vale a mais nova.
  const novos = l.filter((r) => !r.tirar && !((tem.get(r.chave)?.dados.updatedAt ?? '') > r.dados.updatedAt))
  await gravar(novos, l.filter((r) => r.tirar).map((r) => r.chave))
  localStorage.removeItem(URGENTE)
}
window.addEventListener('pagehide', urgente)
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && urgente())

/** O rascunho urgente de quem saiu da conta não fica para trás. */
function esquecerUrgente(d: string) {
  try {
    const l = (JSON.parse(localStorage.getItem(URGENTE) ?? '[]') as Reg[]).filter((r) => !r.chave.startsWith(`${d}|`))
    if (l.length) localStorage.setItem(URGENTE, JSON.stringify(l))
    else localStorage.removeItem(URGENTE)
  } catch {
    localStorage.removeItem(URGENTE)
  }
}

let ultimaLetra = 0
window.addEventListener('input', () => (ultimaLetra = Date.now()), true)
/** O esquema em que a pessoa está escrevendo agora: não se troca a lousa debaixo dela. */
function escrevendoEm() {
  const a = document.activeElement
  const id = a?.closest<HTMLElement>('[data-lousa-id]')?.dataset.lousaId
  return id && (a!.matches('.esq-campo') || (a!.matches('input') && Date.now() - ultimaLetra < 4000)) ? id : undefined
}

function limpos(l: Reg[]) {
  return l.flatMap((r) => {
    const dados = normalizar(r.dados)
    return dados && dados.id === r.id ? [{ ...r, dados }] : []
  })
}

/** Traz para a memória o que outra aba gravou. */
async function reler() {
  const g = geracao
  descarregarTudo()
  await fila
  const l = limpos(await lerDono(dono()))
  const anonimos = est.conta ? (await lerDono(ANON)).length : 0
  if (g !== geracao) return
  const novo = new Map(l.map((r) => [r.id, r]))
  // O que esta aba escreveu enquanto lia vale mais.
  for (const id of escrevendo.keys()) {
    const r = regs.get(id)
    if (r) novo.set(id, r)
    else novo.delete(id)
  }
  const mudaram = [...novo.values()].filter((r) => regs.has(r.id) && regs.get(r.id)!.v !== r.v).map((r) => r.id)
  regs = novo
  publicarItens({ versoes: subirVersao(mudaram), anonimos })
}

// ---- sincronizar com a conta ---------------------------------------------------
let timer: number | undefined
let espera = 5000
let correndo: Promise<void> | null = null

function agendar(ms = 1500) {
  if (!est.conta || est.nuvem === 'expirada') return
  window.clearTimeout(timer)
  timer = window.setTimeout(() => void sincronizar(), ms)
}

export function sincronizar(): Promise<void> {
  if (!est.conta) return Promise.resolve()
  correndo ??= (async () => {
    const g = geracao
    window.clearTimeout(timer)
    adiados.clear()
    publicar({ nuvem: 'enviando' })
    try {
      const passo = async () => {
        await reler()
        if (g === geracao) await enviar(g)
        if (g === geracao) await buscar(g)
      }
      await (navigator.locks ? navigator.locks.request('esquemas-sync', passo) : passo())
      if (g !== geracao) return
      espera = 5000
      if (adiados.size) return agendar(3000)
      const recusa = [...recusas.values()][0]
      publicar({ nuvem: recusa ? 'erro' : 'em-dia', ...(recusa && { erro: recusa.msg }) })
      if (pendentes().length) agendar(400)
    } catch (e) {
      if (g !== geracao) return
      const s = e instanceof ApiErro ? e.status : -1
      if (e instanceof ApiErro && e.corpo.outraConta) {
        // Outra aba entrou com outra conta: esta recarrega nela, e o que falta enviar espera a conta certa.
        descarregarTudo()
        return void fila.then(() => location.reload())
      }
      if (s === 401) return publicar({ nuvem: 'expirada' })
      publicar({ nuvem: s === 0 ? 'sem-rede' : 'erro', ...(s !== 0 && { erro: texto(e) }) })
      agendar(espera)
      espera = Math.min(60_000, espera * 2)
    }
  })().finally(() => (correndo = null))
  return correndo
}
const pendentes = () => [...regs.values()].filter((r) => r.sujo && !adiados.has(r.id) && recusas.get(r.id)?.v !== r.v)
export const porEnviar = () => [...regs.values()].filter((r) => r.sujo).length

/** O servidor confirmou a versão `v` com a `rev` nova; o que foi editado enquanto isso continua por enviar. */
function confirmar(id: string, v: string | null, rev: number) {
  const fn = (r: Reg): Reg => ({ ...r, rev, sujo: r.sujo && r.v !== v })
  const r = regs.get(id)
  if (!r) return
  regs.set(id, fn(r))
  void enfileirar([id], () => atualizar(r.chave, fn))
}
const esquecer = (r: Reg) => guardar([], [r])

/** A versão do servidor entra no lugar da daqui. */
function receber(id: string, dados: string, rev: number) {
  let e: Esquema | null = null
  try {
    e = normalizar(JSON.parse(dados))
  } catch {
    /* cai no aviso abaixo */
  }
  if (!e || e.id !== id) return publicar({ erro: 'Um esquema da conta veio com defeito e não foi aberto.' })
  const d = dono()
  void guardar([{ chave: `${d}|${id}`, dono: d, id, dados: e, rev, v: uid(), sujo: false, excluido: false }])
  publicarItens({ versoes: subirVersao([id]) })
}

async function enviar(g: number) {
  const conta = est.conta!.id
  for (let volta = 0; volta < 1000; volta++) {
    const r = pendentes()[0]
    if (!r) return
    const { id, v, rev } = r
    const dados = JSON.stringify(r.dados)
    const antes = semResposta.get(id)
    try {
      if (r.excluido) {
        if (rev > 0) await api('esquema/excluir', { id, rev }, conta)
        if (g !== geracao) return
        const a = regs.get(id)
        if (a?.excluido) void esquecer(a)
        else if (a) confirmar(id, null, 0) // desfizeram a exclusão enquanto ela ia: volta como novo
      } else {
        if (antes === undefined) semResposta.set(id, dados)
        const s = await api<{ rev: number }>('esquema/salvar', { id, rev, dados }, conta)
        if (g !== geracao) return
        semResposta.delete(id)
        recusas.delete(id)
        confirmar(id, v, s.rev)
      }
    } catch (e) {
      if (g !== geracao) return
      if (!(e instanceof ApiErro)) throw e
      if (e.status === 409 && escrevendoEm() === id) {
        if (antes === undefined) semResposta.delete(id)
        adiados.add(id)
      } else if (e.status === 409) resolver(id, v, dados, e.corpo)
      else if (e.status === 413 || e.status === 422) recusas.set(id, { v, msg: `“${r.dados.title || 'Sem nome'}” não foi para a conta: ${e.message} Ele continua salvo neste navegador.` })
      else throw e
    }
  }
}

function resolver(id: string, v: string, enviado: string, c: Record<string, unknown>) {
  descarregarTudo() // o que está sendo escrito agora entra na versão daqui
  const r = regs.get(id)
  if (!r) return
  const rev = typeof c.rev === 'number' ? c.rev : 0
  const deLa = typeof c.dados === 'string' ? c.dados : null
  const anterior = semResposta.get(id)
  semResposta.delete(id)
  if (r.excluido) {
    if (deLa === null) return void esquecer(r)
    receber(id, deLa, rev)
    return avisar('Este esquema mudou em outro aparelho, então não foi excluído. Confira e exclua de novo se quiser.', 'erro', 7000)
  }
  if (deLa === null) return confirmar(id, null, 0) // excluído em outro lugar, mas editado aqui: volta como novo
  if (deLa === enviado) return confirmar(id, v, rev) // já tinha chegado; só a resposta se perdeu
  if (deLa === anterior) return confirmar(id, null, rev)
  const copia = { ...r.dados, id: uid(), title: `${r.dados.title || 'Sem nome'} (outra versão, ${new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })})` }
  void guardar([regNovo(copia)])
  receber(id, deLa, rev)
  aoSeparar?.(id, copia.id)
  avisar(`“${r.dados.title || 'Sem nome'}” também mudou em outro aparelho. Guardei as duas versões.`, 'ok', 7000)
}
let aoSeparar: ((de: string, para: string) => void) | null = null
export const quandoSeparar = (f: typeof aoSeparar) => void (aoSeparar = f)

async function buscar(g: number) {
  const conta = est.conta!.id
  const { esquemas } = await api<{ esquemas: { id: string; rev: number }[] }>('esquemas', undefined, conta)
  if (g !== geracao) return
  descarregarTudo()
  const la = new Map(esquemas.map((e) => [e.id, e.rev]))
  const sumiram = [...regs.values()].filter((r) => !r.sujo && r.rev > 0 && !la.has(r.id))
  if (sumiram.length) {
    void guardar([], sumiram)
    publicarItens()
  }
  // Quem está escrevendo não perde o campo: a novidade daquele esquema espera a próxima volta.
  const faltam = esquemas.filter((e) => {
    if (e.id === escrevendoEm()) return false
    const r = regs.get(e.id)
    return !r || (!r.sujo && r.rev !== e.rev)
  })
  const proximo = async () => {
    for (let e = faltam.shift(); e; e = faltam.shift()) {
      try {
        const s = await api<{ rev: number; dados: string }>(`esquema&id=${encodeURIComponent(e.id)}`, undefined, conta)
        if (g !== geracao) return
        descarregarTudo()
        if (regs.get(e.id)?.sujo || escrevendoEm() === e.id) continue
        receber(e.id, s.dados, s.rev)
        if (document.querySelector(`[data-lousa-id="${e.id}"]`)) avisar('Este esquema mudou em outro aparelho e foi atualizado aqui. O Desfazer recomeça daqui.', 'ok', 6000)
      } catch (x) {
        if (!(x instanceof ApiErro && x.status === 404)) throw x
      }
    }
  }
  await Promise.all([proximo(), proximo(), proximo(), proximo()])
  await fila
}

// ---- conta ---------------------------------------------------------------------
function contaGuardada(): Conta | null {
  try {
    const c = JSON.parse(localStorage.getItem(CHAVE_CONTA) ?? 'null')
    return c && typeof c.id === 'string' ? c : null
  } catch {
    return null
  }
}
function lembrarConta(c: Conta | null) {
  try {
    if (c) localStorage.setItem(CHAVE_CONTA, JSON.stringify(c))
    else localStorage.removeItem(CHAVE_CONTA)
  } catch {
    /* sem armazenamento: vale até fechar */
  }
}

async function abrirEspaco(conta: Conta | null) {
  descarregarTudo()
  await fila
  geracao++
  correndo = null
  recusas.clear()
  adiados.clear()
  limparAvisos() // um "Desfazer" da conta anterior não vale nesta
  semResposta.clear()
  const l = limpos(await lerDono(donoDe(conta)))
  regs = new Map(l.map((r) => [r.id, r]))
  const anonimos = conta ? (await lerDono(ANON)).length : 0
  publicarItens({ conta, anonimos, versoes: {}, nuvem: conta ? 'enviando' : 'local', erro: null })
}

async function trocarConta(conta: Conta) {
  const velha = est.conta
  lembrarConta(conta)
  await abrirEspaco(conta)
  if (velha && velha.id !== conta.id) {
    // A cópia local da conta anterior sai, menos o que ainda não tinha subido.
    const l = await lerDono(donoDe(velha))
    await gravar([], l.filter((r) => !r.sujo).map((r) => r.chave))
    const n = l.filter((r) => r.sujo && !r.excluido).length
    if (n) publicar({ erro: `${n === 1 ? 'Um esquema' : `${n} esquemas`} de ${velha.email} ainda não ${n === 1 ? 'tinha' : 'tinham'} ido para aquela conta. ${n === 1 ? 'Ele continua' : 'Eles continuam'} neste navegador e ${n === 1 ? 'aparece' : 'aparecem'} quando você entrar com ela de novo.` })
  }
  canal?.postMessage({ t: 'conta' })
  void sincronizar()
}

export async function lerConfig() {
  const c = await api<{ usuario: Conta | null; google: string; ensaio: boolean; contas?: boolean }>('eu')
  publicar({ google: c.google, ensaio: c.ensaio, contas: c.contas !== false })
  return c
}

export async function iniciar() {
  await recuperarUrgente().catch(() => localStorage.removeItem(URGENTE))
  await abrirEspaco(contaGuardada())
  publicar({ pronto: true, ...(!(await temBanco()) && { erro: 'Este navegador não deixa guardar dados (janela anônima?). O que você criar some ao fechar: baixe o PNG ou uma cópia.' }) })
  void tirarSobras([ANON, dono()]).catch(() => {})
  try {
    const { usuario } = await lerConfig()
    if (usuario && usuario.id !== est.conta?.id) await trocarConta(usuario)
    else if (usuario) {
      lembrarConta(usuario)
      publicar({ conta: usuario })
      void sincronizar()
    } else if (est.conta) publicar({ nuvem: 'expirada' })
  } catch {
    if (est.conta) {
      publicar({ nuvem: 'sem-rede' })
      agendar(espera)
    }
  }
}

export async function entrar(rota: 'login/google' | 'login/ensaio', corpo: unknown) {
  const { usuario } = await api<{ usuario: Conta }>(rota, corpo)
  await trocarConta(usuario)
}

/** Devolve quantos esquemas ainda não subiram (e não sai), a não ser que `mesmoAssim`. */
export async function sair(mesmoAssim = false): Promise<number> {
  descarregarTudo()
  const vencida = est.nuvem === 'expirada'
  if (!mesmoAssim) {
    await recuperarUrgente().catch(() => {}) // uma aba fechada no meio da escrita
    await reler()
    if (correndo) await correndo
    if (porEnviar() && !vencida) await sincronizar()
    if (porEnviar()) return porEnviar()
  }
  try {
    await api('sair', {})
  } catch (e) {
    if (!vencida) throw new Error(e instanceof ApiErro && e.status === 0 ? 'Sem internet não dá para sair da conta. Tente quando a conexão voltar.' : texto(e))
  }
  await limparConta()
  return 0
}
export async function excluirConta() {
  await api('conta/excluir', { confirmo: true }, est.conta?.id)
  await limparConta()
}
async function limparConta() {
  const d = dono()
  lembrarConta(null)
  await abrirEspaco(null)
  await gravar([], (await lerDono(d)).map((r) => r.chave))
  esquecerUrgente(d)
  canal?.postMessage({ t: 'conta', apagar: d })
}

/** Leva para a conta o que foi feito sem login (sai do espaço sem login no mesmo passo). */
export async function levarParaConta() {
  if (!est.conta) return 0
  const l = limpos(await lerDono(ANON))
  const novos = l.map((r) => regNovo(regs.has(r.id) || !idBom(r.id) ? { ...r.dados, id: uid() } : r.dados))
  novos.forEach((r) => regs.set(r.id, r))
  await enfileirar(novos.map((r) => r.id), () => gravar(novos, l.map((r) => r.chave)))
  publicarItens({ anonimos: 0 })
  void sincronizar()
  return novos.length
}

// ---- cópia em arquivo ------------------------------------------------------------
export function baixarCopia() {
  descarregarTudo()
  const b = new Blob([JSON.stringify({ app: 'esquemas', versao: 1, esquemas: est.itens }, null, 1)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(b)
  a.download = `esquemas-${agora().slice(0, 10)}.json`
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}
/** Aceita a cópia daqui e o esquemas.json do Lapidário (uma lista). Entra tudo como esquema novo ao lado dos atuais. */
export async function abrirCopia(f: File): Promise<Esquema[]> {
  if (f.size > 60 * 1024 * 1024) throw new Error('Arquivo grande demais.')
  let d: unknown
  try {
    d = JSON.parse(await f.text())
  } catch {
    throw new Error('Este arquivo não é uma cópia de esquemas.')
  }
  const bruta = Array.isArray(d) ? d : (d as { esquemas?: unknown } | null)?.esquemas
  const total = Array.isArray(bruta) ? bruta.reduce((s: number, e) => s + (e?.nos?.length || 0) + (e?.fios?.length || 0), 0) : 0
  const demais = (v: unknown, max: number) => Array.isArray(v) && v.length > max
  if (Array.isArray(bruta) && (bruta.length > 500 || total > 200_000 || bruta.some((e) => demais(e?.nos, MAX_NOS) || demais(e?.fios, MAX_FIOS)))) throw new Error('Esta cópia tem esquemas ou elementos demais para abrir.')
  const l = Array.isArray(bruta) ? bruta.flatMap((x) => normalizar(x) ?? []) : []
  if (!l.length) throw new Error('Não achei nenhum esquema neste arquivo.')
  const vistos = new Set(regs.keys())
  const novos = l.map((e) => {
    const id = vistos.has(e.id) || !idBom(e.id) ? uid() : e.id
    vistos.add(id)
    const quando = Date.parse(e.updatedAt) > 0 ? e.updatedAt : agora() // sem data no arquivo
    return { ...e, id, updatedAt: quando }
  })
  criar(novos)
  return novos
}

// ---- avisos de fora ----------------------------------------------------------------
if (canal)
  canal.onmessage = (ev) => {
    if (ev.data?.t === 'conta' && ev.data.apagar === dono()) {
      // Saíram desta conta: o que esta aba tinha não volta para o navegador.
      descartar = true
      const d = dono()
      void fila.then(async () => gravar([], (await lerDono(d)).map((r) => r.chave))).finally(() => (esquecerUrgente(d), location.reload()))
    } else if (ev.data?.t === 'conta') {
      descarregarTudo()
      void fila.then(() => location.reload())
    } else if (ev.data?.dono === dono()) void reler()
  }
const acordar = () => {
  if (est.pronto && est.conta && est.nuvem !== 'expirada' && document.visibilityState === 'visible') void sincronizar()
}
window.addEventListener('online', acordar)
document.addEventListener('visibilitychange', acordar)
window.setInterval(acordar, 30_000)
