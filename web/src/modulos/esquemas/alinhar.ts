// O alinhador da lousa. Vários selecionados: alinham entre si, pela caixa da seleção. Um só: alinha pelo
// vizinho mais próximo. E o ímã do arrasto (guias).
import { caixaDe, uniao, type Caixa, type No, type Tams } from './tipos'

export type Alinhar = 'esquerda' | 'centro' | 'direita' | 'topo' | 'meio' | 'base' | 'distH' | 'distV' | 'largura' | 'altura'

export function vizinho(nos: No[], id: string, t: Tams): No | null {
  const eu = nos.find((n) => n.id === id)
  if (!eu) return null
  const a = caixaDe(eu, t)
  let melhor: No | null = null
  let dist = Infinity
  for (const n of nos) {
    if (n.id === id || n.tipo === 'moldura') continue
    const b = caixaDe(n, t)
    const dx = Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w))
    const dy = Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h))
    const d = Math.hypot(dx, dy)
    if (d < dist) {
      dist = d
      melhor = n
    }
  }
  return melhor
}

export function alinhar(nos: No[], sel: Set<string>, como: Alinhar, t: Tams): No[] {
  const meus = nos.filter((n) => sel.has(n.id))
  if (!meus.length) return nos
  const ref = meus.length === 1 ? vizinho(nos, meus[0].id, t) : null
  if (meus.length === 1 && !ref) return nos
  const caixas = (ref ? [ref] : meus).map((n) => caixaDe(n, t))
  const r = uniao(caixas)!
  const novo = new Map<string, Partial<No>>()
  if (como === 'distH' || como === 'distV') {
    if (meus.length < 3) return nos
    const h = como === 'distH'
    const l = meus.map((n) => ({ n, c: caixaDe(n, t) })).sort((a, b) => (h ? a.c.x + a.c.w / 2 - b.c.x - b.c.w / 2 : a.c.y + a.c.h / 2 - b.c.y - b.c.h / 2))
    const pri = l[0].c
    const ult = l[l.length - 1].c
    const livre = h ? ult.x + ult.w - pri.x - l.reduce((s, k) => s + k.c.w, 0) : ult.y + ult.h - pri.y - l.reduce((s, k) => s + k.c.h, 0)
    const vao = livre < 0 ? 16 : livre / (l.length - 1) // não cabem: ficam lado a lado, sem sobrepor
    let p = h ? pri.x : pri.y
    for (const { n, c } of l) {
      novo.set(n.id, h ? { x: Math.round(p) } : { y: Math.round(p) })
      p += (h ? c.w : c.h) + vao
    }
  } else
    for (const n of meus) {
      const c = caixaDe(n, t)
      const p: Partial<No> =
        como === 'esquerda' ? { x: r.x }
        : como === 'centro' ? { x: r.x + (r.w - c.w) / 2 }
        : como === 'direita' ? { x: r.x + r.w - c.w }
        : como === 'topo' ? { y: r.y }
        : como === 'meio' ? { y: r.y + (r.h - c.h) / 2 }
        : como === 'base' ? { y: r.y + r.h - c.h }
        : como === 'largura' ? { w: Math.max(...caixas.map((k) => k.w)) }
        : { h: Math.max(...caixas.map((k) => k.h)) }
      if (p.x !== undefined) p.x = Math.round(p.x)
      if (p.y !== undefined) p.y = Math.round(p.y)
      novo.set(n.id, p)
    }
  return nos.map((n) => (novo.has(n.id) ? { ...n, ...novo.get(n.id) } : n))
}

export interface Guia {
  eixo: 'x' | 'y'
  em: number
  de: number
  ate: number
}
/** Ajuste do arrasto para encostar nas bordas e centros dos outros. `folga` em unidades da lousa. */
export function imantar(c: Caixa, outros: Caixa[], folga: number): { dx: number; dy: number; guias: Guia[] } {
  const guias: Guia[] = []
  const eixo = (e: 'x' | 'y') => {
    const pos = (k: Caixa) => (e === 'x' ? [k.x, k.x + k.w / 2, k.x + k.w] : [k.y, k.y + k.h / 2, k.y + k.h])
    let d = 0
    let menor = folga
    let achou: { em: number; k: Caixa } | null = null
    for (const k of outros)
      for (const q of pos(k))
        for (const p of pos(c))
          if (Math.abs(q - p) < menor) {
            menor = Math.abs(q - p)
            d = q - p
            achou = { em: q, k }
          }
    if (achou) {
      const { em, k } = achou as { em: number; k: Caixa }
      guias.push(e === 'x' ? { eixo: e, em, de: Math.min(c.y, k.y), ate: Math.max(c.y + c.h, k.y + k.h) } : { eixo: e, em, de: Math.min(c.x, k.x), ate: Math.max(c.x + c.w, k.x + k.w) })
    }
    return d
  }
  const dx = eixo('x')
  const dy = eixo('y')
  return { dx, dy, guias }
}
