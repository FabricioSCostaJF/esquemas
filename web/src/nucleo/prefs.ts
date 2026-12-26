// Preferências do app (tema, fonte, menu recolhido, última seção…) — localStorage
// `esq.pref.<chave>`, compartilhadas entre todos os componentes que leem a mesma chave.
import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { PALETA_PADRAO, paletaValida, type TemaEfetivo } from './paletas'

const ouvintes = new Map<string, Set<() => void>>()
const memoria = new Map<string, unknown>()

const chaveCheia = (k: string) => `esq.pref.${k}`

function ler<T>(k: string, padrao: T): T {
  if (memoria.has(k)) return memoria.get(k) as T
  let v = padrao
  try {
    const bruto = localStorage.getItem(chaveCheia(k))
    if (bruto != null) v = JSON.parse(bruto) as T
  } catch {
    /* sem armazenamento: fica o padrão */
  }
  memoria.set(k, v)
  return v
}

export function gravarPref<T>(k: string, v: T) {
  memoria.set(k, v)
  try {
    localStorage.setItem(chaveCheia(k), JSON.stringify(v))
  } catch {
    /* segue sem lembrar */
  }
  ouvintes.get(k)?.forEach((f) => f())
}

/** Tira a pref do armazenamento: quem a lê volta ao padrão (e a um padrão novo de versão futura). */
export function apagarPref(k: string) {
  memoria.delete(k)
  try {
    localStorage.removeItem(chaveCheia(k))
  } catch {
    /* sem armazenamento */
  }
  ouvintes.get(k)?.forEach((f) => f())
}

// Entre janelas (Notas, visores, alerta, publicação): a troca feita numa janela chega às outras pelo evento
// `storage` do WebView2. A memória daquela chave cai e os `usePref` dela re-renderizam — sem leitor próprio.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === null) {
      memoria.clear()
      ouvintes.forEach((fs) => fs.forEach((f) => f()))
      return
    }
    if (!e.key.startsWith('esq.pref.')) return
    const k = e.key.slice('esq.pref.'.length)
    memoria.delete(k)
    ouvintes.get(k)?.forEach((f) => f())
  })
}

export function lerPref<T>(k: string, padrao: T): T {
  return ler(k, padrao)
}

export function usePref<T>(k: string, padrao: T): [T, (v: T | ((p: T) => T)) => void] {
  const assinar = useCallback(
    (f: () => void) => {
      if (!ouvintes.has(k)) ouvintes.set(k, new Set())
      ouvintes.get(k)!.add(f)
      return () => ouvintes.get(k)!.delete(f)
    },
    [k],
  )
  const valor = useSyncExternalStore(assinar, () => ler(k, padrao))
  const mudar = useCallback(
    (v: T | ((p: T) => T)) => {
      const atual = ler(k, padrao)
      gravarPref(k, typeof v === 'function' ? (v as (p: T) => T)(atual) : v)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [k],
  )
  return [valor, mudar]
}

// ---------------------------------------------------------------------------
// Tema e escala de fonte — aplicados na raiz do documento.
// ---------------------------------------------------------------------------
export type Tema = 'escuro' | 'claro' | 'sistema'

export const ESCALA_MIN = 0.8
export const ESCALA_MAX = 1.6
export const ESCALA_PASSO = 0.1
export const arred1 = (n: number) => Math.round(n * 10) / 10

export const temaEfetivo = (tema: Tema): TemaEfetivo =>
  tema === 'sistema' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'escuro') : tema === 'claro' ? 'claro' : 'escuro'

/** Tema efetivo + a paleta de cada tema na raiz (`data-tema`, `data-paleta-escuro`, `data-paleta-claro`).
 *  A Lapidário é a ausência do atributo; id desconhecido (paleta removida, pref adulterada) também. */
export function aplicarAparencia(tema: Tema = ler<Tema>('tema', 'sistema')) {
  const raiz = document.documentElement
  const efetivo = temaEfetivo(tema)
  const alvo = (t: TemaEfetivo) => {
    const id = paletaValida(t, ler<string>(`paleta.${t}`, PALETA_PADRAO))
    return id === PALETA_PADRAO ? undefined : id
  }
  const pe = alvo('escuro')
  const pc = alvo('claro')
  if (raiz.dataset.tema === efetivo && raiz.dataset.paletaEscuro === pe && raiz.dataset.paletaClaro === pc) return
  // Troca instantânea: sem dezenas de transições de cor disparando juntas.
  raiz.classList.add('sem-transicao')
  raiz.dataset.tema = efetivo
  if (pe) raiz.dataset.paletaEscuro = pe
  else delete raiz.dataset.paletaEscuro
  if (pc) raiz.dataset.paletaClaro = pc
  else delete raiz.dataset.paletaClaro
  requestAnimationFrame(() => requestAnimationFrame(() => raiz.classList.remove('sem-transicao')))
}
/** Nome antigo: aplica tema E paletas. */
export const aplicarTema = (tema: Tema) => aplicarAparencia(tema)

export function aplicarEscala(escala: number) {
  document.documentElement.style.fontSize = `${16 * escala}px`
}

/** A pele do Lapidário (tema, paletas, tamanho da letra) aplicada na raiz e VIVA: acompanha a troca feita em
 *  qualquer janela (evento `storage`) e a do Windows no "Igual ao Windows". Uma regra para a principal e para
 *  todas as janelas à parte (Notas, Markdown, PDF, alerta da Agenda, publicação). */
export function usePeleDoLapidario() {
  const [tema] = usePref<Tema>('tema', 'sistema')
  const [pe] = usePref<string>('paleta.escuro', PALETA_PADRAO)
  const [pc] = usePref<string>('paleta.claro', PALETA_PADRAO)
  const [escala] = usePref<number>('escala', 1)
  useEffect(() => {
    aplicarAparencia(tema)
    if (tema !== 'sistema') return
    const mq = matchMedia('(prefers-color-scheme: light)')
    const f = () => aplicarAparencia('sistema')
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [tema, pe, pc])
  useEffect(() => {
    const e = Number(escala)
    aplicarEscala(e >= ESCALA_MIN && e <= ESCALA_MAX ? e : 1)
  }, [escala])
}

/** O tema efetivo da raiz agora (segue `data-tema`, inclusive o "Igual ao Windows"). */
export function useTemaEfetivo(): TemaEfetivo {
  return useSyncExternalStore(
    (f) => {
      const ob = new MutationObserver(f)
      ob.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] })
      return () => ob.disconnect()
    },
    () => (document.documentElement.dataset.tema === 'claro' ? 'claro' : 'escuro'),
  )
}
