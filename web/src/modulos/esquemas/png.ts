// Lousa → PNG sem biblioteca: os elementos viram XHTML num <foreignObject>, o SVG vira imagem e a imagem é
// pintada num canvas. Funciona porque a cena se basta (CSS próprio, fontes do sistema, nada externo).
import { CSS_CENA } from './Cena'

export interface OpcoesPng {
  nitidez: number
  transparente?: boolean
  /** Só estes elementos (e os fios entre eles). */
  ids?: Set<string>
}
const MARGEM = 44
const LADO_MAX = 16_000
const AREA_MAX = 120_000_000

/** `cena` = o .esq da tela; a posição e o zoom da tela não entram na foto. */
export async function cenaParaPng(cena: HTMLElement, o: OpcoesPng): Promise<Blob> {
  const mundo = cena.querySelector<HTMLElement>('.esq-mundo')
  if (!mundo) throw new Error('a lousa não está na tela')
  let x1 = Infinity
  let y1 = Infinity
  let x2 = -Infinity
  let y2 = -Infinity
  const somar = (x: number, y: number, w: number, h: number) => {
    x1 = Math.min(x1, x)
    y1 = Math.min(y1, y)
    x2 = Math.max(x2, x + w)
    y2 = Math.max(y2, y + h)
  }
  const fica = (el: Element) => {
    if (!o.ids) return true
    const no = el.getAttribute('data-no')
    return no ? o.ids.has(no) : o.ids.has(el.getAttribute('data-de') ?? '') && o.ids.has(el.getAttribute('data-para') ?? '')
  }
  mundo.querySelectorAll<HTMLElement>('[data-no]').forEach((n) => fica(n) && somar(n.offsetLeft, n.offsetTop, n.offsetWidth, n.offsetHeight))
  mundo.querySelectorAll<SVGGElement>('g[data-fio]').forEach((g) => {
    if (!fica(g)) return
    const b = g.getBBox()
    somar(b.x, b.y, b.width, b.height)
  })
  mundo.querySelectorAll<HTMLElement>('.esq-frot').forEach((r) => fica(r) && somar(r.offsetLeft - r.offsetWidth / 2, r.offsetTop - r.offsetHeight / 2, r.offsetWidth, r.offsetHeight))
  if (!Number.isFinite(x1)) throw new Error('a lousa está vazia')

  const w = Math.ceil(x2 - x1 + MARGEM * 2)
  const h = Math.ceil(y2 - y1 + MARGEM * 2)
  const k = Math.min(o.nitidez, LADO_MAX / w, LADO_MAX / h, Math.sqrt(AREA_MAX / (w * h)))

  const copia = mundo.cloneNode(true) as HTMLElement
  copia.querySelectorAll('[data-ui]').forEach((el) => el.remove())
  copia.querySelectorAll('[data-no],[data-fio]').forEach((el) => fica(el) || el.remove())
  copia.style.transform = 'none'
  copia.style.left = `${MARGEM - x1}px`
  copia.style.top = `${MARGEM - y1}px`
  const raiz = document.createElement('div')
  raiz.className = 'esq'
  raiz.dataset.fundo = cena.dataset.fundo ?? 'claro'
  raiz.style.cssText = `position:relative;overflow:hidden;width:${w}px;height:${h}px${o.transparente ? ';background:none' : ''}`
  // As cores da mesa escura (mesa.ts) vêm como variáveis no elemento.
  for (const v of cena.style) if (v.startsWith('--')) raiz.style.setProperty(v, cena.style.getPropertyValue(v))
  const css = document.createElement('style')
  css.textContent = CSS_CENA
  raiz.append(css, copia)

  // Caracteres que o XML não aceita (e metade solta de emoji) derrubariam a imagem inteira.
  const xhtml = new XMLSerializer()
    .serializeToString(raiz)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
  const W = Math.round(w * k)
  const H = Math.round(h * k)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="0" width="${w}" height="${h}">${xhtml}</foreignObject></svg>`
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('sem memória para a imagem')
  ctx.drawImage(img, 0, 0, W, H)
  return new Promise((ok, falha) => canvas.toBlob((b) => (b ? ok(b) : falha(new Error('não consegui gerar o PNG'))), 'image/png'))
}
