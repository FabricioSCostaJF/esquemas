// Esquemas (22/12/2026) — a lousa: elementos soltos num plano (x, y, largura) e ligações entre eles.
// Mora na coleção `esquemas` (%APPDATA%\com.fabricio.lapidario\esquemas.json). Um agente pode escrever
// direto no arquivo: `normalizar` completa o que faltar e descarta o que não presta.
//
// Texto do cartão, uma linha por item:
//   - item com bolinha      ? pergunta      1. item numerado      # subtítulo
//   > Etapa 1 > Etapa 2 > !Etapa destacada        (o resto é parágrafo)
//   em qualquer texto: **negrito**, *itálico*, `código`
import { uid } from '../../nucleo/util'

export type Cor = 'marinho' | 'azul' | 'ciano' | 'teal' | 'verde' | 'ambar' | 'laranja' | 'vermelho' | 'rosa' | 'roxo' | 'cinza'
export type TipoNo = 'cartao' | 'centro' | 'titulo' | 'texto' | 'nota' | 'forma' | 'numero' | 'moldura'
export type Forma = 'retangulo' | 'pilula' | 'elipse' | 'losango'
export type Fundo = 'claro' | 'branco' | 'escuro'
export type EstiloFio = 'curva' | 'reta' | 'cotovelo'

export interface No {
  id: string
  tipo: TipoNo
  x: number
  y: number
  w: number
  /** Só forma e moldura usam (altura mínima); nos outros a altura sai do conteúdo. */
  h: number
  cor: Cor
  titulo: string
  texto: string
  /** Centro: a linha pequena em caixa alta. */
  rotulo: string
  /** Cartão e número: o que vai na bola; vazio = sem bola. */
  numero: string
  forma: Forma
  /** Forma: cor cheia em vez de tinta clara. */
  cheio: boolean
  /** Título e texto: tamanho da letra em px. */
  tam: number
}

export interface Fio {
  id: string
  de: string
  para: string
  cor: Cor
  estilo: EstiloFio
  seta: boolean
  tracejado: boolean
  rotulo: string
}

export interface Esquema {
  id: string
  title: string
  nos: No[]
  fios: Fio[]
  fundo: Fundo
  createdAt: string
  updatedAt: string
  lastAccessedAt: string
}

/** `hex` pinta barras, bolas e fios; `noEscuro` é o par para o fundo escuro (`letra` = texto nessa cor). */
export const CORES: { id: Cor; nome: string; hex: string; noEscuro: string; letra: string }[] = [
  { id: 'marinho', nome: 'Marinho', hex: '#0f2744', noEscuro: '#40618f', letra: '#f1f5f9' },
  { id: 'azul', nome: 'Azul', hex: '#2563eb', noEscuro: '#2563eb', letra: '#7aa5fb' },
  { id: 'ciano', nome: 'Ciano', hex: '#0284c7', noEscuro: '#0284c7', letra: '#4cbdf3' },
  { id: 'teal', nome: 'Verde-água', hex: '#0d9488', noEscuro: '#0d9488', letra: '#3ccfbf' },
  { id: 'verde', nome: 'Verde', hex: '#16a34a', noEscuro: '#16a34a', letra: '#4fd17f' },
  { id: 'ambar', nome: 'Âmbar', hex: '#c77700', noEscuro: '#c77700', letra: '#f5b53d' },
  { id: 'laranja', nome: 'Laranja', hex: '#ea580c', noEscuro: '#ea580c', letra: '#fb9152' },
  { id: 'vermelho', nome: 'Vermelho', hex: '#dc2626', noEscuro: '#dc2626', letra: '#f98080' },
  { id: 'rosa', nome: 'Rosa', hex: '#db2777', noEscuro: '#db2777', letra: '#f583b6' },
  { id: 'roxo', nome: 'Roxo', hex: '#7c3aed', noEscuro: '#7c3aed', letra: '#b094fa' },
  { id: 'cinza', nome: 'Grafite', hex: '#475569', noEscuro: '#64748b', letra: '#b3bfce' },
]
const POR_COR = new Map(CORES.map((c) => [c.id, c]))
export const corDe = (c: Cor) => POR_COR.get(c) ?? CORES[0]
export const hexDe = (c: Cor, escuro: boolean) => (escuro ? corDe(c).noEscuro : corDe(c).hex)
export function tinta(hex: string, alfa: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alfa})`
}

const RODA: Cor[] = ['azul', 'teal', 'verde', 'laranja', 'vermelho', 'roxo', 'ambar', 'rosa', 'ciano']
/** A próxima cor da roda que nenhum cartão usa ainda. */
export function proximaCor(nos: No[]): Cor {
  const cartoes = nos.filter((n) => n.tipo === 'cartao')
  const usadas = new Set(cartoes.map((n) => n.cor))
  return RODA.find((c) => !usadas.has(c)) ?? RODA[cartoes.length % RODA.length]
}
export function proximoNumero(nos: No[]): string {
  return String(nos.reduce((m, n) => (/^\d+$/.test(n.numero) ? Math.max(m, Number(n.numero)) : m), 0) + 1)
}

const BASE: Record<TipoNo, Partial<No>> = {
  cartao: { w: 380, titulo: 'Título do cartão', texto: '- Primeiro ponto\n- Segundo ponto', cor: 'azul' },
  centro: { w: 420, rotulo: 'Tema', titulo: 'A ideia principal', cor: 'marinho' },
  titulo: { w: 620, texto: 'Título', tam: 30, cor: 'marinho' },
  texto: { w: 340, texto: 'Texto', tam: 15, cor: 'cinza' },
  nota: { w: 210, texto: '- Anotação', cor: 'ambar' },
  forma: { w: 200, h: 90, texto: 'Texto', cor: 'azul' },
  numero: { w: 40, numero: '1', cor: 'azul' },
  moldura: { w: 640, h: 380, titulo: 'Área', cor: 'cinza' },
}
export function novoNo(tipo: TipoNo, p: Partial<No> = {}): No {
  return { id: uid(), tipo, x: 0, y: 0, w: 200, h: 0, cor: 'azul', titulo: '', texto: '', rotulo: '', numero: '', forma: 'retangulo', cheio: false, tam: 15, ...BASE[tipo], ...p }
}
export function novoFio(de: string, para: string, p: Partial<Fio> = {}): Fio {
  return { id: uid(), de, para, cor: 'azul', estilo: 'curva', seta: false, tracejado: false, rotulo: '', ...p }
}

const TIPOS = Object.keys(BASE) as TipoNo[]
const str = (v: unknown, teto = 20_000) => (typeof v === 'string' ? v.slice(0, teto) : '')
const num = (v: unknown, padrao: number, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : padrao)
const um = <T extends string>(v: unknown, l: readonly T[], padrao: T): T => (l.includes(v as T) ? (v as T) : padrao)
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
/** Os mesmos tetos do servidor (server/lib/esquemas.php). A cópia em arquivo que passa deles é recusada antes. */
export const MAX_NOS = 5000
export const MAX_FIOS = 10_000
const lista = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max).filter((x) => x && typeof x === 'object' && !Array.isArray(x)).map(obj) : [])
const IDS_COR = CORES.map((c) => c.id)

export function normalizarNos(bruto: unknown): No[] {
  const vistos = new Set<string>()
  return lista(bruto, MAX_NOS).map((n) => {
    const tipo = um(n.tipo, TIPOS, 'texto')
    const b = novoNo(tipo)
    let id = str(n.id, 80) || b.id
    if (vistos.has(id)) id = uid()
    vistos.add(id)
    return {
      id,
      tipo,
      x: num(n.x, 0, -50_000, 50_000),
      y: num(n.y, 0, -50_000, 50_000),
      w: num(n.w, b.w, 24, 3000),
      h: num(n.h, b.h, 0, 3000),
      cor: um(n.cor, IDS_COR, b.cor),
      titulo: str(n.titulo),
      texto: str(n.texto),
      rotulo: str(n.rotulo),
      numero: str(n.numero, 4),
      forma: um(n.forma, ['retangulo', 'pilula', 'elipse', 'losango'] as const, 'retangulo'),
      cheio: n.cheio === true,
      tam: num(n.tam, b.tam, 10, 120),
    }
  })
}
export function normalizarFios(bruto: unknown, nos: No[]): Fio[] {
  const ids = new Set(nos.map((n) => n.id))
  const vistos = new Set<string>()
  return lista(bruto, MAX_FIOS).flatMap((f) => {
    const de = str(f.de, 80)
    const para = str(f.para, 80)
    if (de === para || !ids.has(de) || !ids.has(para)) return []
    let id = str(f.id, 80) || uid()
    if (vistos.has(id)) id = uid()
    vistos.add(id)
    return [{ id, de, para, cor: um(f.cor, IDS_COR, 'azul'), estilo: um(f.estilo, ['curva', 'reta', 'cotovelo'] as const, 'curva'), seta: f.seta === true, tracejado: f.tracejado === true, rotulo: str(f.rotulo, 300) }]
  })
}
export function normalizar(bruto: unknown): Esquema | null {
  const e = obj(bruto)
  const id = str(e.id, 80)
  if (!id) return null
  const nos = normalizarNos(e.nos)
  const criado = str(e.createdAt, 40) || new Date(0).toISOString()
  const mudado = str(e.updatedAt, 40) || criado
  return {
    id,
    title: str(e.title, 300),
    nos,
    fios: normalizarFios(e.fios, nos),
    fundo: um(e.fundo, ['claro', 'branco', 'escuro'] as const, 'claro'),
    createdAt: criado,
    updatedAt: mudado,
    lastAccessedAt: str(e.lastAccessedAt, 40) || mudado,
  }
}

/** Nome de arquivo a partir do título (sem acento, minúsculo, com _). */
export function nomeArquivo(titulo: string) {
  return (
    titulo
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 70) || 'esquema'
  )
}

// ---- geometria -------------------------------------------------------------
export interface Caixa {
  x: number
  y: number
  w: number
  h: number
}
export type Lado = 'e' | 'd' | 'c' | 'b'
export type Tams = Record<string, { w: number; h: number }>
export const caixaDe = (n: No, t: Tams): Caixa => ({ x: n.x, y: n.y, w: t[n.id]?.w ?? n.w, h: t[n.id]?.h ?? (n.h || 60) })
export function uniao(l: Caixa[]): Caixa | null {
  if (!l.length) return null
  let [x, y, x2, y2] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const c of l) {
    x = Math.min(x, c.x)
    y = Math.min(y, c.y)
    x2 = Math.max(x2, c.x + c.w)
    y2 = Math.max(y2, c.y + c.h)
  }
  return { x, y, w: x2 - x, h: y2 - y }
}
export function ponto(c: Caixa, l: Lado) {
  if (l === 'e') return { x: c.x, y: c.y + c.h / 2 }
  if (l === 'd') return { x: c.x + c.w, y: c.y + c.h / 2 }
  if (l === 'c') return { x: c.x + c.w / 2, y: c.y }
  return { x: c.x + c.w / 2, y: c.y + c.h }
}

export interface Traco {
  d: string
  /** Meio do fio, onde fica o rótulo. */
  mx: number
  my: number
  /** Triângulo da seta (pontos do polygon). */
  ponta: string
}
const f1 = (n: number) => Math.round(n * 10) / 10
/** O caminho entre dois elementos: sai do lado que encara o outro. `colunas` (fio da ideia central): havendo vão
 *  para o lado, sai pelo lado; por cima ou por baixo ele passaria por trás dos cartões da mesma coluna. */
export function tracar(a: Caixa, b: Caixa, estilo: EstiloFio, colunas = false): Traco {
  const vaoX = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w))
  const vaoY = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h))
  const horizontal = vaoX >= vaoY || (colunas && vaoX >= 80)
  const frente = horizontal ? b.x + b.w / 2 >= a.x + a.w / 2 : b.y + b.h / 2 >= a.y + a.h / 2
  const p = ponto(a, horizontal ? (frente ? 'd' : 'e') : frente ? 'b' : 'c')
  const q = ponto(b, horizontal ? (frente ? 'e' : 'd') : frente ? 'c' : 'b')
  const s = frente ? 1 : -1
  const mx = (p.x + q.x) / 2
  const my = (p.y + q.y) / 2
  let d: string
  let ang = horizontal ? (s > 0 ? 0 : Math.PI) : (s * Math.PI) / 2
  if (estilo === 'reta') {
    d = `M${f1(p.x)} ${f1(p.y)} L${f1(q.x)} ${f1(q.y)}`
    ang = Math.atan2(q.y - p.y, q.x - p.x)
  } else if (estilo === 'cotovelo') {
    d = horizontal ? `M${f1(p.x)} ${f1(p.y)} H${f1(mx)} V${f1(q.y)} H${f1(q.x)}` : `M${f1(p.x)} ${f1(p.y)} V${f1(my)} H${f1(q.x)} V${f1(q.y)}`
  } else {
    const k = Math.max(30, Math.abs(horizontal ? q.x - p.x : q.y - p.y) / 2) * s
    d = horizontal
      ? `M${f1(p.x)} ${f1(p.y)} C${f1(p.x + k)} ${f1(p.y)} ${f1(q.x - k)} ${f1(q.y)} ${f1(q.x)} ${f1(q.y)}`
      : `M${f1(p.x)} ${f1(p.y)} C${f1(p.x)} ${f1(p.y + k)} ${f1(q.x)} ${f1(q.y - k)} ${f1(q.x)} ${f1(q.y)}`
  }
  const canto = (dx: number, dy: number) => `${f1(q.x + dx * Math.cos(ang) - dy * Math.sin(ang))},${f1(q.y + dx * Math.sin(ang) + dy * Math.cos(ang))}`
  return { d, mx, my, ponta: `${canto(1, 0)} ${canto(-13, -7)} ${canto(-13, 7)}` }
}

/** Arruma como mapa: o que está ligado ao centro vai para duas colunas, empilhado e centrado; o que pende de
 *  cada cartão anda junto; títulos em cima e notas embaixo se afastam para não encostar. */
export function organizar(e: Esquema, t: Tams): Esquema | null {
  const centro = e.nos.find((n) => n.tipo === 'centro')
  if (!centro) return null
  const c = caixaDe(centro, t)
  const cx = c.x + c.w / 2
  const cy = c.y + c.h / 2
  const viz = (id: string) => e.fios.flatMap((f) => (f.de === id ? [f.para] : f.para === id ? [f.de] : []))
  const por = new Map(e.nos.map((n) => [n.id, n]))
  const diretos = [...new Set(viz(centro.id))].map((id) => por.get(id)!)
  if (!diretos.length) return null
  const delta = new Map<string, { dx: number; dy: number }>([[centro.id, { dx: 0, dy: 0 }]])
  for (const lado of [-1, 1]) {
    const col = diretos.filter((n) => (n.x + caixaDe(n, t).w / 2 < cx ? -1 : 1) === lado).sort((a, b) => a.y - b.y)
    const total = col.reduce((s, n) => s + caixaDe(n, t).h, 0) + 22 * Math.max(0, col.length - 1)
    let y = cy - total / 2
    for (const n of col) {
      const k = caixaDe(n, t)
      delta.set(n.id, { dx: (lado < 0 ? c.x - 112 - k.w : c.x + c.w + 112) - n.x, dy: y - n.y })
      y += k.h + 22
    }
  }
  const fila = diretos.map((n) => n.id)
  while (fila.length) {
    const id = fila.shift()!
    for (const v of viz(id)) if (!delta.has(v)) (delta.set(v, delta.get(id)!), fila.push(v))
  }
  const mover = (n: No, d: { dx: number; dy: number }) => ({ ...n, x: Math.round(n.x + d.dx), y: Math.round(n.y + d.dy) })
  const corpo = uniao(e.nos.filter((n) => delta.has(n.id)).map((n) => caixaDe(mover(n, delta.get(n.id)!), t)))!
  const soltos = e.nos.filter((n) => !delta.has(n.id) && n.tipo !== 'moldura')
  const cima = soltos.filter((n) => n.y + caixaDe(n, t).h / 2 < cy)
  const baixo = soltos.filter((n) => !cima.includes(n))
  const uc = uniao(cima.map((n) => caixaDe(n, t)))
  const ub = uniao(baixo.map((n) => caixaDe(n, t)))
  if (uc) for (const n of cima) delta.set(n.id, { dx: corpo.x - uc.x, dy: corpo.y - 34 - (uc.y + uc.h) })
  if (ub) for (const n of baixo) delta.set(n.id, { dx: corpo.x - ub.x, dy: corpo.y + corpo.h + 34 - ub.y })
  return { ...e, nos: e.nos.map((n) => (delta.has(n.id) ? mover(n, delta.get(n.id)!) : n)) }
}
