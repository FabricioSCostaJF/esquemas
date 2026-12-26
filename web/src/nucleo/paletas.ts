// Paletas de cor por tema (Loom/Ink, 10/12/2026, pedido do Fabricio: "seleciono light ou dark, mas nas
// configurações seleciono paletas diferentes para light e para dark … e no futuro criar outras").
//
// Tema (claro/escuro/igual ao Windows) e paleta são duas escolhas: a paleta do escuro e a paleta do claro ficam
// em `lap.pref.paleta.escuro|claro`, e a raiz leva os dois atributos (`data-paleta-escuro`, `data-paleta-claro`).
// Trocar o tema leva junto a paleta daquele tema, só pelo CSS.
//
// CRIAR UMA PALETA = um arquivo em `src/paletas/<id>.css` (forma em `azure.css`). Este registro descobre a
// pasta sozinho: carrega o CSS, lê o cabeçalho `@paleta` (nome, descrição, ordem) e, dos dois seletores
// canônicos, em que tema ela existe e os tokens dela (a prévia do seletor pinta com eles: a cor mora num lugar
// só). A Lapidário é a base de styles.css e não tem arquivo: é a AUSÊNCIA do atributo.

// Os arquivos de paleta entram no CSS do app (efeito colateral) …
import.meta.glob('../paletas/*.css', { eager: true })
// … e o texto deles, para o registro e a prévia.
const FONTES = import.meta.glob('../paletas/*.css', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>

export type TemaEfetivo = 'escuro' | 'claro'

export interface Paleta {
  id: string
  nome: string
  descricao: string
  ordem: number
  /** Onde ela existe. */
  temas: TemaEfetivo[]
  /** Tokens do bloco de cada tema (`--fundo` → `#1e1e1e`); vazio na Lapidário (vale a base). */
  tokens: Partial<Record<TemaEfetivo, Record<string, string>>>
}

export const PALETA_PADRAO = 'lapidario'

const LAPIDARIO: Paleta = {
  id: PALETA_PADRAO,
  nome: 'Lapidário',
  descricao: 'a pele de sempre',
  ordem: 0,
  temas: ['escuro', 'claro'],
  tokens: {},
}

const SEL_ESCURO = /^:root\[data-paleta-escuro='([\w-]+)'\]:not\(\[data-tema='claro'\]\)$/
const SEL_CLARO = /^:root\[data-tema='claro'\]\[data-paleta-claro='([\w-]+)'\]$/

/** Lê um arquivo de paleta. Exportado para a prova. */
export function lerPaleta(id: string, css: string): Paleta | null {
  const cab = /\/\*\s*@paleta([\s\S]*?)\*\//.exec(css)?.[1] ?? ''
  const campo = (k: string) => new RegExp(`^\\s*${k}:\\s*(.+?)\\s*$`, 'm').exec(cab)?.[1]
  const tokens: Paleta['tokens'] = {}
  const limpo = css.replace(/\/\*[\s\S]*?\*\//g, '')
  for (const m of limpo.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].replace(/\s+/g, ' ').replace(/"/g, "'").trim()
    const tema: TemaEfetivo | null = SEL_ESCURO.exec(sel)?.[1] === id ? 'escuro' : SEL_CLARO.exec(sel)?.[1] === id ? 'claro' : null
    if (!tema) continue
    const t: Record<string, string> = { ...tokens[tema] }
    for (const d of m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);?/g)) t[d[1]] = d[2].trim()
    tokens[tema] = t
  }
  const temas = (['escuro', 'claro'] as const).filter((t) => tokens[t])
  if (!temas.length || id === PALETA_PADRAO) return null
  const ordem = Number(campo('ordem'))
  return { id, nome: campo('nome') ?? id, descricao: campo('descricao') ?? '', ordem: Number.isFinite(ordem) ? ordem : 100, temas, tokens }
}

export const PALETAS: Paleta[] = [
  LAPIDARIO,
  ...Object.entries(FONTES)
    .map(([caminho, css]) => lerPaleta(/([\w-]+)\.css$/.exec(caminho)?.[1] ?? '', css))
    .filter((p): p is Paleta => !!p)
    .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR')),
]

export const paletasDoTema = (tema: TemaEfetivo) => PALETAS.filter((p) => p.temas.includes(tema))

/** O id que vale para o tema: um desconhecido, ou que não existe nesse tema, vira a Lapidário. */
export function paletaValida(tema: TemaEfetivo, id: unknown): string {
  return typeof id === 'string' && PALETAS.some((p) => p.id === id && p.temas.includes(tema)) ? id : PALETA_PADRAO
}

export const paletaPorId = (id: string) => PALETAS.find((p) => p.id === id) ?? LAPIDARIO

/** Estilo que pinta uma prévia com a paleta: vai num elemento com `data-tema={tema}` (a base Lapidário
 *  daquele tema) e sobrescreve os tokens pelo `style` — a mesma fonte de cor da casca. */
export function estiloDaPaleta(id: string, tema: TemaEfetivo): Record<string, string> {
  return { ...(paletaPorId(id).tokens[tema] ?? {}) }
}
