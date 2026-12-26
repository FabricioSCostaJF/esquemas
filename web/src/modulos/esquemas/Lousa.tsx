// A lousa: colocar, arrastar, ligar, editar no lugar, alinhar. Gestos por delegação no quadro inteiro
// (data-no, data-fio, data-ancora, data-alca); a camada de seleção é desenhada por cima, em px de tela.
import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceBetween, AlignStartHorizontal,
  AlignStartVertical, AlignVerticalSpaceBetween, ArrowRight, Bold, BringToFront, Circle, CircleDot, Code, Copy, Diamond, Download, Frame, GitBranchPlus,
  Hand, Hash, HelpCircle, Italic, List, ListOrdered, Magnet, Maximize, Minus, MousePointer2, MoveHorizontal, MoveVertical, PaintBucket, Pill, Plus, Redo2, SendToBack,
  ListChecks, Pencil, Spline, Square, StickyNote, Trash2, Type, Undo2, Waypoints, Workflow, CreditCard, Heading, ArrowRightFromLine, CornerDownRight, SlidersHorizontal,
} from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as PE, type ReactNode } from 'react'
import { avisar } from '../../nucleo/aviso'
import { usePref } from '../../nucleo/prefs'
import { useAntesDeSair } from '../../nucleo/saida'
import { uid } from '../../nucleo/util'
import { Dica } from '../../ui/comum'
import { alinhar, imantar, vizinho, type Alinhar, type Guia } from './alinhar'
import { CSS_CENA, Cena, type CampoNo } from './Cena'
import { DialogoExportar } from './Exportar'
import { useMesaEscura } from './mesa'
import {
  CORES, MAX_FIOS, MAX_NOS, caixaDe, normalizarFios, normalizarNos, novoFio, novoNo, organizar, ponto, proximaCor, proximoNumero, tracar, uniao,
  type Caixa, type Cor, type Esquema, type Fio, type Forma, type Fundo, type Lado, type No, type Tams, type TipoNo,
} from './tipos'

type Ferramenta = 'mover' | 'mao' | 'ligar' | TipoNo | `forma:${Forma}`
const FERRAMENTAS: { id: Ferramenta; nome: string; tecla: string; Icone: typeof Hand }[] = [
  { id: 'mover', nome: 'Selecionar e mover', tecla: 'V', Icone: MousePointer2 },
  { id: 'mao', nome: 'Mão (ou segure Espaço)', tecla: 'H', Icone: Hand },
  { id: 'cartao', nome: 'Cartão numerado', tecla: 'C', Icone: CreditCard },
  { id: 'centro', nome: 'Ideia central', tecla: 'I', Icone: CircleDot },
  { id: 'titulo', nome: 'Título', tecla: 'T', Icone: Heading },
  { id: 'texto', nome: 'Texto', tecla: 'X', Icone: Type },
  { id: 'nota', nome: 'Nota adesiva', tecla: 'N', Icone: StickyNote },
  { id: 'numero', nome: 'Número', tecla: 'M', Icone: Hash },
  { id: 'forma:retangulo', nome: 'Retângulo', tecla: 'R', Icone: Square },
  { id: 'forma:pilula', nome: 'Pílula', tecla: 'P', Icone: Pill },
  { id: 'forma:elipse', nome: 'Elipse', tecla: 'O', Icone: Circle },
  { id: 'forma:losango', nome: 'Losango (decisão)', tecla: 'D', Icone: Diamond },
  { id: 'moldura', nome: 'Área (agrupa)', tecla: 'A', Icone: Frame },
  { id: 'ligar', nome: 'Ligar: arraste de um elemento a outro', tecla: 'L', Icone: Spline },
]
const ALINHAR: { id: Alinhar; nome: string; Icone: typeof Hand; min: number }[] = [
  { id: 'esquerda', nome: 'Alinhar à esquerda', Icone: AlignStartVertical, min: 1 },
  { id: 'centro', nome: 'Centralizar na horizontal', Icone: AlignCenterVertical, min: 1 },
  { id: 'direita', nome: 'Alinhar à direita', Icone: AlignEndVertical, min: 1 },
  { id: 'topo', nome: 'Alinhar ao topo', Icone: AlignStartHorizontal, min: 1 },
  { id: 'meio', nome: 'Centralizar na vertical', Icone: AlignCenterHorizontal, min: 1 },
  { id: 'base', nome: 'Alinhar à base', Icone: AlignEndHorizontal, min: 1 },
  { id: 'distH', nome: 'Espaço igual na horizontal (3 ou mais)', Icone: AlignHorizontalSpaceBetween, min: 3 },
  { id: 'distV', nome: 'Espaço igual na vertical (3 ou mais)', Icone: AlignVerticalSpaceBetween, min: 3 },
  { id: 'largura', nome: 'Mesma largura', Icone: MoveHorizontal, min: 1 },
  { id: 'altura', nome: 'Mesma altura', Icone: MoveVertical, min: 1 },
]

interface Vista { x: number; y: number; z: number }
interface P { x: number; y: number }
type Gesto =
  /** `toque`: o dedo desceu num elemento não selecionado; sem andar, é um toque nele. */
  | { t: 'pan'; sx: number; sy: number; v: Vista; toque?: string }
  | { t: 'mover'; ini: P; ids: Set<string>; base: Esquema; andou: boolean; clicado: string; jaEra: boolean }
  | { t: 'alca'; ini: P; id: string; w: number; h: number; base: Esquema }
  /** `area`: começou dentro de uma área; sem arrastar, é um clique nela. */
  | { t: 'laco'; ini: P; antes: Set<string>; area?: string }
  | { t: 'ligar'; de: string; lado: Lado | null; ini: P }

const MESAS: { id: Fundo; nome: string; dica: string; cor: string }[] = [
  { id: 'claro', nome: 'Clara', dica: 'Mesa clara, levemente acinzentada', cor: '#e9edf3' },
  { id: 'branco', nome: 'Branca', dica: 'Mesa branca', cor: '#ffffff' },
  { id: 'escuro', nome: 'Escura', dica: 'Mesa escura, no tom do tema escuro', cor: '' },
]

const MARCA = 'lapidario/esquema:'
const emCampo = (el: EventTarget | null) => {
  const t = el as HTMLElement | null
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)
}
const limitar = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
const dentro = (p: P, c: Caixa) => p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h

/** Onde cada esquema estava na tela: voltar a ele, ou receber uma versão nova, não muda a vista. */
const vistas = new Map<string, Vista>()
export const mesmaVista = (de: string, para: string) => void (vistas.has(de) && vistas.set(para, vistas.get(de)!))

export function Lousa({ inicial, organizarJa, ativo, onSalvar }: { inicial: Esquema; organizarJa: boolean; ativo: boolean; onSalvar: (e: Esquema) => void }) {
  const [doc, setDoc] = useState(inicial)
  const docRef = useRef(doc)
  const [tams, setTams] = useState<Tams>({})
  const tamsRef = useRef(tams)
  const [vista, setVista] = useState<Vista>(() => vistas.get(inicial.id) ?? { x: 0, y: 0, z: 1 })
  const vistaRef = useRef(vista)
  vistaRef.current = vista
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [selFios, setSelFios] = useState<Set<string>>(new Set())
  const [editando, setEditando] = useState<{ id: string; novo: boolean; corpo?: boolean } | null>(null)
  const editRef = useRef(editando)
  editRef.current = editando
  const [ferr, setFerr] = useState<Ferramenta>('mover')
  const [espaco, setEspaco] = useState(false)
  /** Toque: cada toque soma ou tira um elemento da seleção. */
  const [varios, setVarios] = useState(false)
  useEffect(() => {
    if (!sel.size) setVarios(false)
  }, [sel])
  /** Teclado: de onde sai a ligação (tecla L) e o último elemento por onde se passou. */
  const origem = useRef<string | null>(null)
  const passou = useRef<string | null>(null)
  const [guias, setGuias] = useState<Guia[]>([])
  const [laco, setLaco] = useState<Caixa | null>(null)
  const [puxando, setPuxando] = useState<{ d: string; ponta: string; alvo: string | null } | null>(null)
  const [ima, setIma] = usePref<boolean>('esquemas.ima', true)
  const [exportar, setExportar] = useState(false)
  const mesaEscura = useMesaEscura()
  const [, setMesa] = usePref<Fundo>('esquemas.mesa', 'claro') // a próxima lousa nasce com a última escolha
  const quadro = useRef<HTMLDivElement>(null)
  const cena = useRef<HTMLDivElement>(null)
  const gesto = useRef<Gesto | null>(null)
  /** Toque: dois dedos aproximam e movem a vista; o que o primeiro dedo tinha começado é desfeito. */
  const dedos = useRef(new Map<number, P>())
  const pinca = useRef<{ d: number; c: P; v: Vista } | null>(null)

  // ---- documento, histórico e gravação
  const hist = useRef<{ antes: Esquema[]; depois: Esquema[] }>({ antes: [], depois: [] })
  const [, tique] = useState(0)
  const timer = useRef<number | undefined>(undefined)
  const salvarRef = useRef(onSalvar)
  salvarRef.current = onSalvar
  const descarregar = useCallback(() => {
    if (timer.current === undefined) return
    window.clearTimeout(timer.current)
    timer.current = undefined
    salvarRef.current(docRef.current)
  }, [])
  useEffect(() => descarregar, [descarregar])
  useAntesDeSair(descarregar)
  const por = useCallback((e: Esquema) => {
    docRef.current = e
    setDoc(e)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(descarregar, 400)
  }, [descarregar])
  const registrar = useCallback((antes: Esquema) => {
    if (antes === docRef.current) return
    hist.current.antes = [...hist.current.antes.slice(-99), antes]
    hist.current.depois = []
    tique((n) => n + 1)
  }, [])
  const mudar = useCallback((fn: (e: Esquema) => Esquema) => {
    const antes = docRef.current
    const novo = fn(antes)
    if (novo === antes) return
    por(novo)
    registrar(antes)
  }, [por, registrar])

  // ---- edição de texto no lugar: uma sessão inteira = um passo do desfazer
  const antesDaEdicao = useRef<Esquema | null>(null)
  const encerrar = useCallback(() => {
    const ed = editRef.current
    if (!ed) return
    editRef.current = null
    setEditando(null)
    const n = docRef.current.nos.find((k) => k.id === ed.id)
    if (n && (n.tipo === 'titulo' || n.tipo === 'texto') && !n.texto.trim()) {
      por({ ...docRef.current, nos: docRef.current.nos.filter((k) => k.id !== n.id), fios: docRef.current.fios.filter((f) => f.de !== n.id && f.para !== n.id) })
      setSel(new Set())
    }
    if (antesDaEdicao.current) registrar(antesDaEdicao.current)
    antesDaEdicao.current = null
  }, [por, registrar])
  /** `antes` = o documento antes de o elemento nascer (criar + escrever = um passo só). */
  const editar = useCallback((id: string, novo = false, antes?: Esquema, corpo = false) => {
    encerrar()
    antesDaEdicao.current = antes ?? docRef.current
    setSelFios(new Set())
    setSel(new Set([id]))
    setEditando({ id, novo, corpo })
  }, [encerrar])
  const onTexto = useCallback((id: string, k: CampoNo, v: string) => {
    por({ ...docRef.current, nos: docRef.current.nos.map((n) => (n.id === id ? { ...n, [k]: k === 'numero' ? v.replace(/\s/g, '').slice(0, 4) : v } : n)) })
  }, [por])
  const andarHist = useCallback((d: 'antes' | 'depois') => {
    encerrar()
    const h = hist.current
    const e = h[d].pop()
    if (!e) return
    h[d === 'antes' ? 'depois' : 'antes'].push(docRef.current)
    por({ ...e, title: docRef.current.title }) // o nome não faz parte do desfazer
    const vivos = new Set(e.nos.map((n) => n.id))
    setSel((s) => new Set([...s].filter((i) => vivos.has(i))))
    setSelFios(new Set())
    tique((n) => n + 1)
  }, [encerrar, por])

  // ---- medidas (altura sai do conteúdo): lidas depois de cada desenho
  const pendente = useRef<'organizar' | 'ajustar' | null>(organizarJa ? 'organizar' : vistas.has(inicial.id) ? null : 'ajustar')
  useEffect(() => {
    if (!pendente.current) vistas.set(inicial.id, vista)
  }, [vista, inicial.id])
  useLayoutEffect(() => {
    if (!quadro.current?.offsetWidth) return // painel escondido
    const novo: Tams = {}
    let mudou = false
    cena.current?.querySelectorAll<HTMLElement>('[data-no]').forEach((el) => {
      const id = el.dataset.no!
      const v = tamsRef.current[id]
      const w = el.offsetWidth
      const h = el.offsetHeight
      novo[id] = v && v.w === w && v.h === h ? v : { w, h }
      if (novo[id] !== v) mudou = true
    })
    if (mudou || Object.keys(novo).length !== Object.keys(tamsRef.current).length) {
      tamsRef.current = novo
      setTams(novo)
    }
    if (!pendente.current) return
    if (pendente.current === 'organizar') {
      const e = organizar(docRef.current, novo)
      if (e) por(e)
    }
    pendente.current = null
    enquadrar(undefined, true)
  })

  const enquadrar = useCallback((ids?: Set<string>, abrindo = false) => {
    const q = quadro.current
    if (!q) return
    const u = uniao(docRef.current.nos.filter((n) => !ids?.size || ids.has(n.id)).map((n) => caixaDe(n, tamsRef.current)))
    const W = q.clientWidth
    const H = q.clientHeight
    if (!u) return setVista({ x: W / 2, y: H / 2, z: 1 })
    // Folga à esquerda (barra de ferramentas) e no topo (barra da seleção).
    const z = limitar(Math.min((W - 130) / u.w, (H - 120) / u.h), 0.1, 1.25)
    // No celular, abrir com o mapa inteiro deixaria a letra ilegível: começa perto, na ideia central.
    if (abrindo && W < 640 && z < 0.5) {
      const foco = docRef.current.nos.find((n) => n.tipo === 'centro') ?? docRef.current.nos[0]
      const c = caixaDe(foco, tamsRef.current)
      return setVista({ z: 0.6, x: W / 2 + 24 - (c.x + c.w / 2) * 0.6, y: H / 2 - (c.y + c.h / 2) * 0.6 })
    }
    setVista({ z, x: 80 + (W - 110 - u.w * z) / 2 - u.x * z, y: 62 + (H - 110 - u.h * z) / 2 - u.y * z })
  }, [])

  // Começou a escrever: a barra de texto precisa de espaço acima do elemento.
  useLayoutEffect(() => {
    const n = editando && docRef.current.nos.find((k) => k.id === editando.id)
    const W = quadro.current?.clientWidth ?? 0
    // No celular, escrever aproxima até dar para ler, com o elemento no alto (o teclado cobre a parte de baixo).
    if (n && W < 640) {
      const w = tamsRef.current[n.id]?.w ?? n.w
      setVista((v) => {
        const z = limitar(Math.max(v.z, (W - 24) / w), 0.7, 1.2)
        return { z, x: 12 - n.x * z, y: 68 - n.y * z }
      })
    } else if (n) setVista((v) => (n.y * v.z + v.y < 68 ? { ...v, y: 68 - n.y * v.z } : v))
  }, [editando])

  // ---- vista
  const naLousa = (cx: number, cy: number, v = vistaRef.current): P => {
    const r = quadro.current!.getBoundingClientRect()
    return { x: (cx - r.left - v.x) / v.z, y: (cy - r.top - v.y) / v.z }
  }
  const zoom = useCallback((fator: number, px?: number, py?: number) => {
    const q = quadro.current!
    const X = px ?? q.clientWidth / 2
    const Y = py ?? q.clientHeight / 2
    setVista((v) => {
      const z = limitar(v.z * fator, 0.1, 4)
      return { z, x: X - ((X - v.x) / v.z) * z, y: Y - ((Y - v.y) / v.z) * z }
    })
  }, [])
  useEffect(() => {
    const q = quadro.current
    if (!q) return
    const roda = (e: WheelEvent) => {
      e.preventDefault()
      const r = q.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) zoom(Math.exp(-limitar(e.deltaY, -120, 120) * 0.0022), e.clientX - r.left, e.clientY - r.top)
      else setVista((v) => ({ ...v, x: v.x - (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX), y: v.y - (e.shiftKey ? 0 : e.deltaY) }))
    }
    q.addEventListener('wheel', roda, { passive: false })
    return () => q.removeEventListener('wheel', roda)
  }, [zoom])

  // ---- criar
  const criar = (f: Ferramenta, p: P) => {
    const antes = docRef.current
    const [tipo, forma] = f.split(':') as [TipoNo, Forma | undefined]
    const extra: Partial<No> =
      tipo === 'cartao' ? { cor: proximaCor(antes.nos), numero: proximoNumero(antes.nos) }
      : tipo === 'numero' ? { numero: proximoNumero(antes.nos), cor: proximaCor(antes.nos) }
      : forma ? { forma, ...(forma === 'losango' ? { w: 220, h: 150 } : forma === 'pilula' ? { h: 60 } : {}) }
      : {}
    const n = novoNo(tipo, extra)
    n.x = Math.round(p.x - (tipo === 'titulo' || tipo === 'texto' ? 0 : n.w / 2))
    n.y = Math.round(p.y - (n.h ? n.h / 2 : 24))
    por({ ...antes, nos: tipo === 'moldura' ? [n, ...antes.nos] : [...antes.nos, n] })
    setFerr('mover')
    editar(n.id, true, antes)
  }
  /** Cartão novo já ligado: Tab, o botão Ramo, ou puxar um fio e soltar no vazio. */
  const ramo = (deId: string, lado: Lado | null, solto?: P) => {
    encerrar()
    const antes = docRef.current
    const de = antes.nos.find((n) => n.id === deId)
    if (!de) return
    const a = caixaDe(de, tamsRef.current)
    const centro = antes.nos.find((n) => n.tipo === 'centro')
    let l = lado
    if (!l && de.tipo === 'centro') {
      const filhos = antes.fios.flatMap((f) => (f.de === deId ? [f.para] : f.para === deId ? [f.de] : [])).map((id) => antes.nos.find((n) => n.id === id)!)
      const esq = filhos.filter((n) => n.x + caixaDe(n, tamsRef.current).w / 2 < a.x + a.w / 2).length
      l = esq <= filhos.length - esq ? 'e' : 'd'
    }
    if (!l) l = centro && a.x + a.w / 2 < caixaDe(centro, tamsRef.current).x ? 'e' : 'd'
    const forma = de.tipo === 'forma'
    const w = forma ? de.w : de.tipo === 'cartao' ? a.w : 420
    const h = forma ? de.h : 120
    const cor = forma ? de.cor : proximaCor(antes.nos)
    const n = forma ? novoNo('forma', { w, h, cor, forma: 'retangulo' }) : novoNo('cartao', { w, cor, numero: proximoNumero(antes.nos) })
    if (solto) Object.assign(n, { x: solto.x - (l === 'e' ? w : l === 'd' ? 0 : w / 2), y: solto.y - (l === 'c' ? h : l === 'b' ? 0 : h / 2) })
    else {
      n.x = l === 'e' ? a.x - 112 - w : l === 'd' ? a.x + a.w + 112 : a.x + a.w / 2 - w / 2
      n.y = l === 'c' ? a.y - 90 - h : l === 'b' ? a.y + a.h + 90 : a.y + a.h / 2 - h / 2
      // Desce até achar lugar livre.
      const ocupado = () => antes.nos.map((k) => ({ k, c: caixaDe(k, tamsRef.current) })).find(({ k, c }) => k.tipo !== 'moldura' && n.x < c.x + c.w && n.x + w > c.x && n.y < c.y + c.h + 12 && n.y + h + 12 > c.y)
      for (let i = 0, o = ocupado(); o && i < 200; i++, o = ocupado()) {
        if (l === 'e' || l === 'd') n.y = o.c.y + o.c.h + 22
        else n.x = o.c.x + o.c.w + 22
      }
    }
    n.x = Math.round(n.x)
    n.y = Math.round(n.y)
    por({ ...antes, nos: [...antes.nos, n], fios: [...antes.fios, novoFio(deId, n.id, { cor, seta: forma })] })
    // Nasceu fora da tela: a lousa anda até ele.
    const q = quadro.current!
    setVista((v) => {
      const px = (ini: number, tam: number, a: number, b: number) => (ini < a ? a - ini : ini + tam > b ? Math.max(a - ini, b - ini - tam) : 0)
      return { ...v, x: v.x + px(n.x * v.z + v.x, w * v.z, 80, q.clientWidth - 40), y: v.y + px(n.y * v.z + v.y, 180 * v.z, 70, q.clientHeight - 60) }
    })
    editar(n.id, true, antes)
  }
  const ligar = (de: string, para: string) => {
    if (de === para) return
    const ja = docRef.current.fios.find((f) => (f.de === de && f.para === para) || (f.de === para && f.para === de))
    if (ja) return (setSel(new Set()), setSelFios(new Set([ja.id])))
    const a = docRef.current.nos.find((n) => n.id === de)!
    const b = docRef.current.nos.find((n) => n.id === para)!
    const f = novoFio(de, para, { cor: a.tipo === 'centro' ? b.cor : a.cor, seta: a.tipo === 'forma' || b.tipo === 'forma' })
    mudar((e) => ({ ...e, fios: [...e.fios, f] }))
    setSel(new Set())
    setSelFios(new Set([f.id]))
  }
  const noSob = (p: P, fora?: string) =>
    [...docRef.current.nos].reverse().filter((n) => n.id !== fora && dentro(p, caixaDe(n, tamsRef.current))).sort((a, b) => Number(a.tipo === 'moldura') - Number(b.tipo === 'moldura'))[0] ?? null

  /** Quem recebe o fio: a área onde o próprio elemento está não conta (ali é lugar vazio). */
  const alvoDoFio = (p: P, de: string) => {
    const n = noSob(p, de)
    const c = caixaDe(docRef.current.nos.find((k) => k.id === de)!, tamsRef.current)
    return n?.tipo === 'moldura' && dentro({ x: c.x + c.w / 2, y: c.y + c.h / 2 }, caixaDe(n, tamsRef.current)) ? null : n
  }
  /** A seleção mais o que está dentro das áreas selecionadas. */
  const comDentro = (ids: Set<string>) => {
    const r = new Set(ids)
    for (const n of docRef.current.nos)
      if (n.tipo === 'moldura' && ids.has(n.id)) {
        const m = caixaDe(n, tamsRef.current)
        for (const k of docRef.current.nos) {
          const c = caixaDe(k, tamsRef.current)
          if (dentro(c, m) && dentro({ x: c.x + c.w, y: c.y + c.h }, m)) r.add(k.id)
        }
      }
    return r
  }

  // ---- toque com dois dedos (fase de captura: vem antes dos gestos de um dedo)
  const doisDedos = () => {
    const [a, b] = [...dedos.current.values()]
    const r = quadro.current!.getBoundingClientRect()
    return { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), c: { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top } }
  }
  const dedoBaixa = (ev: PE<HTMLDivElement>) => {
    if (ev.pointerType !== 'touch') return
    if (ev.isPrimary) dedos.current.clear() // dedo que saiu sem avisar não fica contado
    if ((ev.target as HTMLElement).closest('[data-painel]')) return
    dedos.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
    if (dedos.current.size < 2) return
    ev.stopPropagation()
    if (dedos.current.size > 2) return
    const g = gesto.current
    if (g && ((g.t === 'mover' && g.andou) || g.t === 'alca')) por(g.base)
    gesto.current = null
    setGuias([])
    setLaco(null)
    setPuxando(null)
    pinca.current = { ...doisDedos(), v: vistaRef.current }
  }
  const dedoMexe = (ev: PE<HTMLDivElement>) => {
    if (!dedos.current.has(ev.pointerId)) return
    dedos.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
    const p = pinca.current
    if (!p) return
    ev.stopPropagation()
    const { d, c } = doisDedos()
    const z = limitar((p.v.z * d) / p.d, 0.1, 4)
    setVista({ z, x: c.x - ((p.c.x - p.v.x) / p.v.z) * z, y: c.y - ((p.c.y - p.v.y) / p.v.z) * z })
  }
  const dedoSobe = (ev: PE<HTMLDivElement>) => {
    dedos.current.delete(ev.pointerId)
    if (dedos.current.size < 2) pinca.current = null
  }

  // ---- gestos
  const baixar = (ev: PE<HTMLDivElement>) => {
    const alvo = ev.target as HTMLElement
    if (alvo.closest('[data-painel]')) return
    const noEl = alvo.closest<HTMLElement>('[data-no]')
    const id = noEl?.dataset.no
    if (editRef.current) {
      if (id === editRef.current.id) return // clique dentro do que está sendo escrito
      encerrar()
    }
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (ev.button === 1 || (ev.button === 0 && (espaco || ferr === 'mao'))) {
      ev.preventDefault()
      gesto.current = { t: 'pan', sx: ev.clientX, sy: ev.clientY, v: vistaRef.current }
      return ev.currentTarget.setPointerCapture(ev.pointerId)
    }
    if (ev.button !== 0) return
    const p = naLousa(ev.clientX, ev.clientY)
    const anc = alvo.closest<HTMLElement>('[data-ancora]')
    const alca = alvo.closest<HTMLElement>('[data-alca]')
    if (anc || (ferr === 'ligar' && id)) gesto.current = { t: 'ligar', de: anc?.dataset.de ?? id!, lado: (anc?.dataset.ancora as Lado) ?? null, ini: p }
    else if (alca) {
      const n = docRef.current.nos.find((k) => k.id === alca.dataset.alca)!
      const c = caixaDe(n, tamsRef.current)
      gesto.current = { t: 'alca', ini: p, id: n.id, w: c.w, h: c.h, base: docRef.current }
    } else if (ferr !== 'mover' && ferr !== 'ligar' && ferr !== 'mao') {
      ev.preventDefault()
      return criar(ferr, p)
    } else if (id) {
      const jaEra = sel.has(id)
      if (ev.pointerType === 'touch' && !jaEra) {
        // No toque, arrastar por cima de um elemento anda pela lousa; para mover o elemento, toca-se nele antes.
        gesto.current = { t: 'pan', sx: ev.clientX, sy: ev.clientY, v: vistaRef.current, toque: id }
        return ev.currentTarget.setPointerCapture(ev.pointerId)
      }
      const area = docRef.current.nos.find((n) => n.id === id && n.tipo === 'moldura')
      if (area && !jaEra) {
        // O miolo de uma área não selecionada é lousa: dá para laçar ali. Nome e borda pegam a área.
        const c = caixaDe(area, tamsRef.current)
        const f = 12 / vistaRef.current.z
        if (p.y > c.y + 44 && p.x > c.x + f && p.x < c.x + c.w - f && p.y < c.y + c.h - f) {
          if (!ev.shiftKey) (setSel(new Set()), setSelFios(new Set()))
          gesto.current = { t: 'laco', ini: p, antes: ev.shiftKey ? sel : new Set(), area: id }
          return ev.currentTarget.setPointerCapture(ev.pointerId)
        }
      }
      let ids = new Set(sel)
      if (ev.shiftKey) ids.has(id) ? ids.delete(id) : ids.add(id)
      else if (!jaEra) ids = new Set([id])
      setSel(ids)
      if (!ev.shiftKey) setSelFios(new Set())
      if (!ids.has(id)) return
      // A área leva junto o que está dentro dela.
      const levar = comDentro(ids)
      gesto.current = { t: 'mover', ini: p, ids: levar, base: docRef.current, andou: false, clicado: id, jaEra: jaEra && !ev.shiftKey }
    } else {
      const fio = alvo.closest<HTMLElement>('[data-fio]')?.dataset.fio
      if (fio) {
        setSelFios((s) => (ev.shiftKey ? new Set(s.has(fio) ? [...s].filter((i) => i !== fio) : [...s, fio]) : new Set([fio])))
        if (!ev.shiftKey) setSel(new Set())
        return
      }
      if (!ev.shiftKey && !(varios && ev.pointerType === 'touch')) {
        setSel(new Set())
        setSelFios(new Set())
      }
      // No toque, um dedo no vazio anda pela lousa.
      gesto.current = ev.pointerType === 'touch' ? { t: 'pan', sx: ev.clientX, sy: ev.clientY, v: vistaRef.current } : { t: 'laco', ini: p, antes: ev.shiftKey ? sel : new Set() }
    }
    ev.currentTarget.setPointerCapture(ev.pointerId)
  }

  const mexer = (ev: PE<HTMLDivElement>) => {
    const g = gesto.current
    if (!g) return
    if (g.t === 'pan') return setVista({ ...g.v, x: g.v.x + ev.clientX - g.sx, y: g.v.y + ev.clientY - g.sy })
    const p = naLousa(ev.clientX, ev.clientY)
    const z = vistaRef.current.z
    let dx = p.x - g.ini.x
    let dy = p.y - g.ini.y
    if (g.t === 'mover') {
      if (!g.andou && Math.hypot(dx, dy) * z < 4) return
      g.andou = true
      if (ev.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0)
      let gs: Guia[] = []
      if (ima && !ev.altKey) {
        const u = uniao(g.base.nos.filter((n) => g.ids.has(n.id)).map((n) => caixaDe(n, tamsRef.current)))!
        const r = imantar({ ...u, x: u.x + dx, y: u.y + dy }, g.base.nos.filter((n) => !g.ids.has(n.id)).map((n) => caixaDe(n, tamsRef.current)), 7 / z)
        dx += r.dx
        dy += r.dy
        gs = r.guias
      }
      setGuias(gs)
      por({ ...g.base, nos: g.base.nos.map((n) => (g.ids.has(n.id) ? { ...n, x: Math.round(n.x + dx), y: Math.round(n.y + dy) } : n)) })
    } else if (g.t === 'alca') {
      por({
        ...g.base,
        nos: g.base.nos.map((n) => {
          if (n.id !== g.id) return n
          let w = g.w + dx
          let h = g.h + dy
          if (ima && !ev.altKey) {
            const r = imantar({ x: n.x + w, y: n.y + h, w: 0, h: 0 }, g.base.nos.filter((k) => k.id !== n.id).map((k) => caixaDe(k, tamsRef.current)), 7 / z)
            w += r.dx
            h += r.dy
          }
          const livre = n.tipo === 'forma' || n.tipo === 'moldura'
          return { ...n, w: Math.round(limitar(w, n.tipo === 'numero' ? 40 : 80, 3000)), h: livre ? Math.round(limitar(h, 40, 3000)) : 0 }
        }),
      })
    } else if (g.t === 'laco') {
      if (!laco && Math.hypot(dx, dy) * z < 4) return
      const c = { x: Math.min(p.x, g.ini.x), y: Math.min(p.y, g.ini.y), w: Math.abs(dx), h: Math.abs(dy) }
      setLaco(c)
      const s = new Set(g.antes)
      for (const n of docRef.current.nos) {
        const k = caixaDe(n, tamsRef.current)
        const toca = k.x < c.x + c.w && k.x + k.w > c.x && k.y < c.y + c.h && k.y + k.h > c.y
        // A área só entra se o laço a envolver inteira (senão laçar dentro dela seria impossível).
        if (n.tipo === 'moldura' ? dentro(k, c) && dentro({ x: k.x + k.w, y: k.y + k.h }, c) : toca) s.add(n.id)
      }
      setSel(s)
    } else {
      const de = docRef.current.nos.find((n) => n.id === g.de)!
      const alvo = alvoDoFio(p, g.de)
      const a = caixaDe(de, tamsRef.current)
      const b = alvo ? caixaDe(alvo, tamsRef.current) : { ...p, w: 0, h: 0 }
      const t = tracar(a, b, 'curva')
      setPuxando({ d: t.d, ponta: t.ponta, alvo: alvo?.id ?? null })
    }
  }

  const soltar = (ev: PE<HTMLDivElement>) => {
    const g = gesto.current
    gesto.current = null
    setGuias([])
    setLaco(null)
    setPuxando(null)
    if (g?.t === 'pan' && g.toque && ev.type === 'pointerup' && Math.hypot(ev.clientX - g.sx, ev.clientY - g.sy) < 8) {
      setSel(varios ? new Set([...sel, g.toque]) : new Set([g.toque]))
      setSelFios(new Set())
    }
    if (g?.t === 'laco' && g.area && !laco) setSel(new Set([...g.antes, g.area]))
    if (!g || g.t === 'pan' || g.t === 'laco') return
    if (g.t === 'ligar') {
      if (ev.type === 'pointercancel') return
      const p = naLousa(ev.clientX, ev.clientY)
      const andou = Math.hypot(p.x - g.ini.x, p.y - g.ini.y) * vistaRef.current.z > 6
      const alvo = andou ? alvoDoFio(p, g.de) : null
      if (alvo) ligar(g.de, alvo.id)
      else if (!andou && g.lado) ramo(g.de, g.lado)
      else if (andou && !dentro(p, caixaDe(docRef.current.nos.find((n) => n.id === g.de)!, tamsRef.current))) {
        const de = docRef.current.nos.find((n) => n.id === g.de)!
        const a = caixaDe(de, tamsRef.current)
        const dx = p.x - a.x - a.w / 2
        const dy = p.y - a.y - a.h / 2
        ramo(g.de, Math.abs(dx) - a.w / 2 > Math.abs(dy) - a.h / 2 ? (dx < 0 ? 'e' : 'd') : dy < 0 ? 'c' : 'b', p)
      }
      return setFerr('mover')
    }
    if (g.t === 'mover' && !g.andou) {
      if (varios && ev.pointerType === 'touch') setSel(new Set([...sel].filter((i) => i !== g.clicado)))
      else if (g.jaEra && sel.size > 1) setSel(new Set([g.clicado]))
      return
    }
    registrar(g.base)
  }

  const duplo = (ev: React.MouseEvent) => {
    const alvo = ev.target as HTMLElement
    if (alvo.closest('[data-painel],[data-ancora],[data-alca],textarea')) return
    // A captura do ponteiro entrega o duplo clique ao quadro: quem está embaixo se acha pela posição.
    const p = naLousa(ev.clientX, ev.clientY)
    const n = noSob(p)
    if (n && (n.tipo !== 'moldura' || p.y < n.y + 44)) {
      const cab = quadro.current!.querySelector(`[data-no="${CSS.escape(n.id)}"] .esq-cab`)
      editar(n.id, false, undefined, n.tipo === 'cartao' && (!cab || ev.clientY > cab.getBoundingClientRect().bottom))
    }
    else if (!alvo.closest('[data-fio]')) criar('texto', p)
  }

  // ---- ações da seleção
  const apagar = () => {
    encerrar()
    mudar((e) => ({ ...e, nos: e.nos.filter((n) => !sel.has(n.id)), fios: e.fios.filter((f) => !selFios.has(f.id) && !sel.has(f.de) && !sel.has(f.para)) }))
    setSel(new Set())
    setSelFios(new Set())
  }
  const colarNos = (nos: No[], fios: Fio[], dx: number, dy: number) => {
    if (docRef.current.nos.length + nos.length > MAX_NOS || docRef.current.fios.length + fios.length > MAX_FIOS) return avisar(`Um esquema vai até ${MAX_NOS} elementos`, 'erro')
    const ids = new Map(nos.map((n) => [n.id, uid()]))
    const novos = nos.map((n) => ({ ...n, id: ids.get(n.id)!, x: Math.round(n.x + dx), y: Math.round(n.y + dy) }))
    mudar((e) => ({ ...e, nos: [...novos.filter((n) => n.tipo === 'moldura'), ...e.nos, ...novos.filter((n) => n.tipo !== 'moldura')], fios: [...e.fios, ...fios.map((f) => ({ ...f, id: uid(), de: ids.get(f.de)!, para: ids.get(f.para)! }))] }))
    setSel(new Set(novos.map((n) => n.id)))
    setSelFios(new Set())
  }
  const recorte = () => {
    const s = comDentro(sel)
    return { nos: doc.nos.filter((n) => s.has(n.id)), fios: doc.fios.filter((f) => s.has(f.de) && s.has(f.para)) }
  }
  const duplicar = () => {
    const r = recorte()
    if (r.nos.length) colarNos(r.nos, r.fios, 28, 28)
  }
  const naCor = (cor: Cor) =>
    mudar((e) => ({
      ...e,
      nos: e.nos.map((n) => (sel.has(n.id) ? { ...n, cor } : n)),
      // O fio que tinha a cor do elemento acompanha.
      fios: e.fios.map((f) => {
        const dono = e.nos.find((n) => sel.has(n.id) && (n.id === f.de || n.id === f.para) && n.cor === f.cor)
        return selFios.has(f.id) || dono ? { ...f, cor } : f
      }),
    }))
  const nosSel = (p: (n: No) => Partial<No>) => mudar((e) => ({ ...e, nos: e.nos.map((n) => (sel.has(n.id) ? { ...n, ...p(n) } : n)) }))
  const fiosSel = (p: Partial<Fio>) => mudar((e) => ({ ...e, fios: e.fios.map((f) => (selFios.has(f.id) ? { ...f, ...p } : f)) }))
  const camada = (frente: boolean) =>
    mudar((e) => {
      const s = e.nos.filter((n) => sel.has(n.id))
      const r = e.nos.filter((n) => !sel.has(n.id))
      return { ...e, nos: frente ? [...r, ...s] : [...s, ...r] }
    })
  const fazerAlinhar = (a: Alinhar) => 
    mudar((e) => {
      const nos = alinhar(e.nos, sel, a, tamsRef.current)
      // A área leva junto o que está dentro dela, como no arrasto.
      const levar = new Map<string, P>()
      e.nos.forEach((n, i) => {
        const d = { x: nos[i].x - n.x, y: nos[i].y - n.y }
        if (n.tipo !== 'moldura' || !sel.has(n.id) || (!d.x && !d.y)) return
        for (const id of comDentro(new Set([n.id]))) if (!sel.has(id) && !levar.has(id)) levar.set(id, d)
      })
      return { ...e, nos: levar.size ? nos.map((n) => (levar.has(n.id) ? { ...n, x: n.x + levar.get(n.id)!.x, y: n.y + levar.get(n.id)!.y } : n)) : nos }
    })
  const arrumar = () => {
    encerrar()
    const novo = organizar(docRef.current, tamsRef.current)
    if (!novo) return avisar('Organizar precisa de uma ideia central com elementos ligados a ela', 'erro')
    mudar(() => novo)
    requestAnimationFrame(() => enquadrar())
  }

  // ---- teclado
  const teclaRef = useRef<(e: KeyboardEvent) => void>(() => {})
  teclaRef.current = (e) => {
    if (document.querySelector('[role="dialog"]')) return
    const k = e.key.toLowerCase()
    const ctrl = e.ctrlKey || e.metaKey
    if (editRef.current && (e.target as HTMLElement).closest?.('.esq-no')) {
      if (k === 'escape' || (ctrl && k === 'enter')) {
        e.preventDefault()
        encerrar()
      } else if (ctrl && k === 'i') {
        e.preventDefault()
        cercar('*')
      } else if (k === 'tab') {
        // Entre os campos o Tab anda sozinho; depois do último, termina e abre um ramo.
        const campos = [...(e.target as HTMLElement).closest('.esq-no')!.querySelectorAll('textarea')]
        const i = campos.indexOf(e.target as HTMLTextAreaElement) + (e.shiftKey ? -1 : 1)
        if (campos[i]) return
        e.preventDefault()
        const n = docRef.current.nos.find((x) => x.id === editRef.current!.id)
        if (e.shiftKey || !n) return
        encerrar()
        if (n.tipo === 'cartao' || n.tipo === 'centro' || n.tipo === 'forma') ramo(n.id, null)
      }
      return
    }
    if (emCampo(e.target)) return
    // Com o foco num botão, Espaço, Enter e Tab são dele.
    if ([' ', 'enter', 'tab'].includes(k) && (e.target as HTMLElement).closest?.('button,a,[role=separator]')) return
    if (editRef.current && !['shift', 'control', 'alt', 'meta'].includes(k)) encerrar() // o foco saiu do texto
    const parar = () => e.preventDefault()
    if (ctrl && k === 'z') (parar(), andarHist(e.shiftKey ? 'depois' : 'antes'))
    else if (ctrl && k === 'y') (parar(), andarHist('depois'))
    else if (ctrl && k === 'a') (parar(), setSel(new Set(doc.nos.map((n) => n.id))))
    else if (ctrl && k === 'd') (parar(), duplicar())
    else if (ctrl && k === 'e') (parar(), setExportar(true))
    else if (ctrl || e.altKey) return
    else if (k === ' ') (parar(), setEspaco(true))
    else if (k === 'escape') (setFerr('mover'), setSel(new Set()), setSelFios(new Set()))
    else if (k === 'delete' || k === 'backspace') sel.size + selFios.size && (parar(), apagar())
    else if (k === 'enter' && !['mover', 'mao', 'ligar'].includes(ferr)) {
      // Pelo teclado: escolhe a ferramenta pela tecla e o Enter coloca no meio da tela.
      parar()
      const q = quadro.current!.getBoundingClientRect()
      criar(ferr, naLousa(q.left + q.width / 2, q.top + q.height / 2))
    } else if (k === 'enter' && ferr === 'ligar' && sel.size === 1) {
      // Pelo teclado: L no primeiro, ponto ou vírgula até o outro, Enter liga.
      parar()
      const [id] = sel
      if (origem.current && origem.current !== id) {
        ligar(origem.current, id)
        setFerr('mover')
      } else {
        origem.current = id
        avisar('Vá até o outro elemento com ponto ou vírgula e aperte Enter', 'ok', 4000)
      }
    } else if ('.,<>'.includes(k) && doc.nos.length) {
      // Com Shift, soma à seleção.
      parar()
      const ida = k === '.' || k === '>'
      const i = doc.nos.findIndex((n) => (passou.current && sel.has(passou.current) ? n.id === passou.current : sel.has(n.id)))
      const n = doc.nos[(i < 0 ? (ida ? 0 : doc.nos.length - 1) : i + (ida ? 1 : -1) + doc.nos.length) % doc.nos.length]
      passou.current = n.id
      const c = caixaDe(n, tamsRef.current)
      const q = quadro.current!
      setSel(new Set(e.shiftKey ? [...sel, n.id] : [n.id]))
      setSelFios(new Set())
      setVista((v) => (c.x * v.z + v.x < 0 || c.y * v.z + v.y < 0 || (c.x + c.w) * v.z + v.x > q.clientWidth || (c.y + c.h) * v.z + v.y > q.clientHeight ? { ...v, x: q.clientWidth / 2 - (c.x + c.w / 2) * v.z, y: q.clientHeight / 2 - (c.y + c.h / 2) * v.z } : v))
    } else if (k === 'enter' && sel.size === 1) (parar(), editar([...sel][0]))
    else if (k === 'tab' && sel.size === 1 && !e.shiftKey) (parar(), ramo([...sel][0], null))
    else if (k.startsWith('arrow') && sel.size) {
      parar()
      const d = e.shiftKey ? 10 : 1
      const s = comDentro(sel)
      const dx = k === 'arrowleft' ? -d : k === 'arrowright' ? d : 0
      const dy = k === 'arrowup' ? -d : k === 'arrowdown' ? d : 0
      mudar((x) => ({ ...x, nos: x.nos.map((n) => (s.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n)) }))
    } else if (e.code === 'Digit1' && e.shiftKey) (parar(), enquadrar())
    else {
      const f = FERRAMENTAS.find((x) => x.tecla.toLowerCase() === k)
      if (f && !e.shiftKey) {
        parar()
        setFerr(f.id)
        origem.current = f.id === 'ligar' && sel.size === 1 ? [...sel][0] : null
        if (origem.current) avisar('Vá até o outro elemento com ponto ou vírgula e aperte Enter', 'ok', 4000)
      }
    }
  }
  const copiarRef = useRef<(e: ClipboardEvent) => void>(() => {})
  copiarRef.current = (e) => {
    if (emCampo(e.target) || document.querySelector('[role="dialog"]')) return
    if (e.type !== 'paste') {
      const r = recorte()
      if (!r.nos.length || !window.getSelection()?.isCollapsed) return
      e.preventDefault()
      e.clipboardData?.setData('text/plain', MARCA + JSON.stringify(r))
      if (e.type === 'cut') apagar()
      return
    }
    const texto = e.clipboardData?.getData('text/plain') ?? ''
    if (!texto.trim()) return
    e.preventDefault()
    const q = quadro.current!
    const v = vistaRef.current
    const meio = { x: (q.clientWidth / 2 - v.x) / v.z, y: (q.clientHeight / 2 - v.y) / v.z }
    if (texto.startsWith(MARCA)) {
      try {
        const r = JSON.parse(texto.slice(MARCA.length)) as { nos?: unknown; fios?: unknown }
        if ([r.nos, r.fios].some((l) => Array.isArray(l) && l.length > 2000)) return avisar('Elementos demais para colar de uma vez (até 2000)', 'erro')
        const nos = normalizarNos(r.nos)
        const mesmos = nos.some((n) => doc.nos.some((k) => k.id === n.id))
        const u = uniao(nos.map((n) => caixaDe(n, tamsRef.current)))
        if (u) colarNos(nos, normalizarFios(r.fios, nos), mesmos ? 28 : meio.x - u.x - u.w / 2, mesmos ? 28 : meio.y - u.y - u.h / 2)
      } catch {
        avisar('Não entendi o que foi copiado', 'erro')
      }
      return
    }
    if (texto.trim().length > 20_000) avisar('O texto passou de 20.000 letras: colei só o começo', 'erro', 6000)
    const n = novoNo('nota', { w: 280, texto: texto.trim().slice(0, 20_000), x: Math.round(meio.x - 140), y: Math.round(meio.y - 50) })
    mudar((d) => ({ ...d, nos: [...d.nos, n] }))
    setSel(new Set([n.id]))
  }
  useEffect(() => {
    if (!ativo) {
      setEspaco(false)
      encerrar()
      return
    }
    const tecla = (e: KeyboardEvent) => teclaRef.current(e)
    const sobe = (e: KeyboardEvent) => e.key === ' ' && setEspaco(false)
    const area = (e: ClipboardEvent) => copiarRef.current(e)
    window.addEventListener('keydown', tecla)
    window.addEventListener('keyup', sobe)
    for (const t of ['copy', 'cut', 'paste'] as const) window.addEventListener(t, area)
    return () => {
      window.removeEventListener('keydown', tecla)
      window.removeEventListener('keyup', sobe)
      for (const t of ['copy', 'cut', 'paste'] as const) window.removeEventListener(t, area)
    }
  }, [ativo, encerrar])

  // ---- camada de seleção (px de tela)
  const tela = (c: Caixa) => ({ left: c.x * vista.z + vista.x, top: c.y * vista.z + vista.y, width: c.w * vista.z, height: c.h * vista.z })
  const escolhidos = doc.nos.filter((n) => sel.has(n.id))
  const unico = escolhidos.length === 1 ? escolhidos[0] : null
  const fiosEsc = doc.fios.filter((f) => selFios.has(f.id))
  const u = uniao(escolhidos.map((n) => caixaDe(n, tams)))
  const ancoraBarra = u ?? (fiosEsc[0] ? uniao(fiosEsc.flatMap((f) => doc.nos.filter((n) => n.id === f.de || n.id === f.para).map((n) => caixaDe(n, tams)))) : null)
  const movendo = guias.length > 0 || !!laco || !!puxando || (gesto.current?.t === 'mover' && gesto.current.andou)
  const cursor = espaco || ferr === 'mao' ? 'grab' : ferr === 'mover' ? 'default' : 'crosshair'
  const pontos = doc.fundo === 'escuro' ? mesaEscura['--pontos'] : '#d5dce7'
  const passo = 24 * vista.z * (vista.z < 0.45 ? 4 : 1)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const selExport = useMemo(() => comDentro(sel), [sel, exportar])
  const viz = useMemo(() => (unico ? vizinho(doc.nos, unico.id, tams) : null), [doc.nos, unico, tams])

  return (
    <div className="flex min-w-0 flex-1 flex-col" data-salva-sozinho data-lousa-id={doc.id}>
      <style>{CSS_CENA}</style>
      <div className="flex h-12 shrink-0 items-center gap-1.5 overflow-x-auto border-b border-border px-3 [scrollbar-width:none]">
        <input value={doc.title} onChange={(e) => por({ ...docRef.current, title: e.target.value })} aria-label="Nome do esquema" placeholder="Nome do esquema" maxLength={300} className="h-8 min-w-24 sm:min-w-32 flex-1 rounded-md bg-transparent px-2 text-sm font-semibold outline-none hover:bg-elevado focus:bg-elevado focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary" />
        <B r="Desfazer (Ctrl+Z)" on={() => andarHist('antes')} off={!hist.current.antes.length} I={Undo2} />
        <B r="Refazer (Ctrl+Y)" on={() => andarHist('depois')} off={!hist.current.depois.length} I={Redo2} />
        <button type="button" title="Trocar a cor da mesa" aria-label={`Mesa ${MESAS.find((m) => m.id === doc.fundo)?.nome ?? ''}: trocar`} onClick={() => {
          const m = MESAS[(MESAS.findIndex((x) => x.id === doc.fundo) + 1) % MESAS.length].id
          mudar((d) => ({ ...d, fundo: m }))
          setMesa(m)
        }} className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-elevado sm:hidden">
          <span className="size-4 rounded-full border border-borda-forte" style={{ background: doc.fundo === 'escuro' ? mesaEscura['--fundo'] : MESAS.find((m) => m.id === doc.fundo)?.cor }} />
        </button>
        <Risco />
        <B r="Organizar em volta da ideia central" on={arrumar} I={Workflow} />
        <B r={ima ? 'Ímã ligado: encosta e mostra guias ao arrastar (Alt solta)' : 'Ímã desligado'} on={() => setIma(!ima)} lig={ima} I={Magnet} />
        <div role="radiogroup" aria-label="Mesa" className="flex shrink-0 rounded-lg border border-border bg-card p-0.5 max-sm:hidden">
          {MESAS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={doc.fundo === m.id}
              title={m.dica}
              aria-label={m.nome}
              onClick={() => {
                mudar((d) => (d.fundo === m.id ? d : { ...d, fundo: m.id }))
                setMesa(m.id)
              }}
              className={`inline-flex h-[1.625rem] items-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors ${doc.fundo === m.id ? 'bg-primary-tinta text-primary' : 'text-texto-2 hover:text-foreground'}`}
            >
              <span className="size-3 rounded-full border border-borda-forte" style={{ background: m.id === 'escuro' ? mesaEscura['--fundo'] : m.cor }} />
              <span className="hidden lg:inline">{m.nome}</span>
            </button>
          ))}
        </div>
        <button type="button" onClick={() => (encerrar(), setExportar(true))} disabled={!doc.nos.length} className="sticky right-0 ml-1 inline-flex max-lg:shadow-[0_0_0_12px_var(--fundo)] h-8 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary-forte disabled:bg-elevado disabled:text-muted-foreground">
          <Download className="size-3.5" /> <span className="hidden lg:inline">Exportar</span> PNG
        </button>
      </div>

      <div
        ref={quadro}
        data-lousa
        tabIndex={0}
        role="application"
        aria-label="Lousa. Uma tecla escolhe o elemento e Enter coloca. Ponto e vírgula passam pelos elementos (com Shift, somam à seleção), Enter edita, L e Enter ligam dois."
        className="focus-visible:-outline-offset-2 relative min-h-0 flex-1 select-none overflow-hidden"
        style={{ touchAction: 'none', cursor }}
        onPointerDownCapture={dedoBaixa}
        onPointerMoveCapture={dedoMexe}
        onPointerUpCapture={dedoSobe}
        onPointerCancelCapture={dedoSobe}
        onScroll={(e) => {
          // O navegador rola o quadro para mostrar o cursor de quem escreve: isso vira movimento da vista.
          const q = e.currentTarget
          const { scrollLeft: x, scrollTop: y } = q
          if (!x && !y) return
          q.scrollTo(0, 0)
          setVista((v) => ({ ...v, x: v.x - x, y: v.y - y }))
        }}
        onPointerDown={baixar}
        onPointerMove={mexer}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        onDoubleClick={duplo}
        onContextMenu={(e) => !emCampo(e.target) && e.preventDefault()}
      >
        <div ref={cena} className="esq absolute inset-0" data-fundo={doc.fundo} style={{ ...(doc.fundo === 'escuro' ? mesaEscura : {}), backgroundImage: `radial-gradient(circle, ${pontos} 1.1px, transparent 1.3px)`, backgroundSize: `${passo}px ${passo}px`, backgroundPosition: `${vista.x}px ${vista.y}px` }}>
          <div className="esq-mundo" style={{ transform: `translate(${vista.x}px,${vista.y}px) scale(${vista.z})` }}>
            <Cena e={doc} tams={tams} editando={editando} selFios={selFios} onTexto={onTexto} />
          </div>
        </div>

        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {escolhidos.map((n) => (
            <div key={n.id} data-marca className="absolute rounded-[5px] ring-2 ring-primary" style={tela(caixaDe(n, tams))} />
          ))}
          {puxando?.alvo && <div className="absolute rounded-md ring-4 ring-primary/60" style={tela(caixaDe(doc.nos.find((n) => n.id === puxando.alvo)!, tams))} />}
          {laco && <div className="absolute border border-primary bg-primary/10" style={tela(laco)} />}
          {guias.map((g, i) => (
            <div key={i} data-guia className="absolute bg-[#ec4899]" style={g.eixo === 'x' ? { left: g.em * vista.z + vista.x, top: g.de * vista.z + vista.y, width: 1, height: (g.ate - g.de) * vista.z } : { left: g.de * vista.z + vista.x, top: g.em * vista.z + vista.y, height: 1, width: (g.ate - g.de) * vista.z }} />
          ))}
          {puxando && (
            <svg className="absolute inset-0 size-full overflow-visible">
              <g transform={`translate(${vista.x} ${vista.y}) scale(${vista.z})`}>
                <path d={puxando.d} fill="none" stroke="var(--color-primary)" strokeWidth={3 / vista.z} strokeLinecap="round" strokeDasharray={`${7 / vista.z} ${6 / vista.z}`} />
                <polygon points={puxando.ponta} fill="var(--color-primary)" />
              </g>
            </svg>
          )}
          {unico && !editando && !movendo && !varios && (
            <>
              {(['e', 'd', 'c', 'b'] as Lado[]).map((l) => {
                const p = ponto(caixaDe(unico, tams), l)
                const f = 17
                return (
                  <div key={l} data-ancora={l} data-de={unico.id} title="Arraste para ligar; clique para criar um ramo" className="pointer-events-auto absolute grid size-5 -translate-x-1/2 -translate-y-1/2 cursor-crosshair place-items-center rounded-full border-2 border-primary bg-card text-primary hover:bg-primary hover:text-white" style={{ left: p.x * vista.z + vista.x + (l === 'e' ? -f : l === 'd' ? f : 0), top: p.y * vista.z + vista.y + (l === 'c' ? -f : l === 'b' ? f : 0) }}>
                    <Plus className="size-3" strokeWidth={3} />
                  </div>
                )
              })}
              {u && <div data-alca={unico.id} title="Arraste para mudar o tamanho" className="pointer-events-auto absolute size-3.5 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize rounded-[4px] border-2 border-primary bg-card" style={{ left: (u.x + u.w) * vista.z + vista.x, top: (u.y + u.h) * vista.z + vista.y }} />}
            </>
          )}
        </div>

        {!doc.nos.length && (
          <p className="pointer-events-none absolute inset-0 grid place-items-center px-16 text-center text-sm" style={{ color: doc.fundo === 'escuro' ? '#94a0b2' : '#64748b' }}>
            <span className="[@media(hover:none)]:hidden">
              Escolha um elemento na barra e clique aqui para colocar.
              <br />
              Duplo clique escreve um texto.
            </span>
            <span className="hidden [@media(hover:none)]:inline">Toque em um elemento da barra e depois aqui. Dois toques escrevem um texto.</span>
          </p>
        )}

        <div data-painel role="toolbar" aria-label="Elementos" className={`${editando ? 'max-sm:hidden ' : ''}absolute left-3 top-1/2 flex max-h-[calc(100%-1.5rem)] -translate-y-1/2 max-sm:left-2 max-sm:top-2 max-sm:max-h-[calc(100%-7.5rem)] max-sm:translate-y-0 cursor-default flex-col gap-0.5 overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-flutua [scrollbar-width:none]`}>
          {FERRAMENTAS.map((f) => (
            <div key={f.id} className={f.id === 'cartao' || f.id === 'forma:retangulo' || f.id === 'ligar' ? 'border-t border-border pt-0.5' : ''}>
              <B r={`${f.nome} · ${f.tecla}`} on={() => setFerr(f.id)} lig={ferr === f.id} I={f.Icone} lado="direita" />
            </div>
          ))}
        </div>

        {ancoraBarra && !movendo && (
          <Flutuante caixa={tela(ancoraBarra)} quadro={quadro} folga={editando ? 14 : 34}>
            {editando ? (
              <>
                <B r="Negrito (seleção)" on={() => cercar('**')} I={Bold} />
                <B r="Itálico (Ctrl+I)" on={() => cercar('*')} I={Italic} />
                <B r="Código" on={() => cercar('`')} I={Code} />
                {(unico?.tipo === 'cartao' || unico?.tipo === 'nota') && (
                  <>
                    <Risco />
                    <B r="Lista: - item" on={() => prefixo('- ')} I={List} />
                    <B r="Lista numerada: 1. item" on={() => prefixo('1. ')} I={ListOrdered} />
                    <B r="Pergunta: ? item" on={() => prefixo('? ')} I={HelpCircle} />
                    <B r="Etapas: > Uma > Duas > !Destacada" on={() => prefixo('> ')} I={ArrowRight} />
                    <B r="Subtítulo: # texto" on={() => prefixo('# ')} I={Heading} />
                  </>
                )}
                <Risco />
                <button type="button" onClick={encerrar} className="h-8 rounded-lg px-2.5 text-xs font-semibold text-primary hover:bg-primary-tinta">Pronto</button>
              </>
            ) : (
              <>
                <B r="Somar outros à seleção" on={() => setVarios(!varios)} lig={varios} I={ListChecks} cl="[@media(hover:hover)]:hidden" />
                {unico && <B r="Editar o texto (Enter)" on={() => editar(unico.id)} I={Pencil} cl="max-sm:order-[-3]" />}
                <div className="flex items-center gap-1 px-1" role="group" aria-label="Cor">
                  {CORES.map((c) => {
                    const on = [...escolhidos, ...fiosEsc].every((x) => x.cor === c.id)
                    return <button key={c.id} type="button" title={c.nome} aria-label={c.nome} aria-pressed={on} onClick={() => naCor(c.id)} className={`size-[1.15rem] shrink-0 rounded-full transition-transform hover:scale-115 ${on ? 'ring-2 ring-foreground ring-offset-2 ring-offset-card' : ''}`} style={{ background: c.hex, boxShadow: on ? undefined : '0 0 0 1px rgba(148,163,184,.55)' }} />
                  })}
                </div>
                {escolhidos.length > 0 && (
                  <>
                    <Risco />
                    {ALINHAR.map((a) => (
                      <B key={a.id} r={unico && viz ? `${a.nome} com o vizinho mais próximo` : a.nome} on={() => fazerAlinhar(a.id)} off={unico ? !viz || a.min > 1 : escolhidos.length < a.min} I={a.Icone} />
                    ))}
                    <Risco />
                  </>
                )}
                {(unico?.tipo === 'cartao' || unico?.tipo === 'numero') && (
                  <input key={unico.id} value={unico.numero} onChange={(e) => nosSel(() => ({ numero: e.target.value.replace(/\s/g, '').slice(0, 4) }))} aria-label="Número" title="Número (vazio = sem bola)" placeholder="nº" className="h-7 w-10 rounded-md border border-border bg-background text-center text-xs outline-none focus:border-primary" />
                )}
                {escolhidos.length > 0 && escolhidos.every((n) => n.tipo === 'titulo' || n.tipo === 'texto') && (
                  <>
                    <B r="Letra menor" on={() => nosSel((n) => ({ tam: limitar(Math.round(n.tam / 1.15), 10, 120) }))} I={Minus} />
                    <span className="w-6 text-center text-xs tabular-nums">{escolhidos[0].tam}</span>
                    <B r="Letra maior" on={() => nosSel((n) => ({ tam: limitar(Math.ceil(n.tam * 1.15), 10, 120) }))} I={Plus} />
                  </>
                )}
                {escolhidos.length > 0 && escolhidos.every((n) => n.tipo === 'forma') && <B r="Cor cheia" on={() => nosSel(() => ({ cheio: !escolhidos[0].cheio }))} lig={escolhidos[0].cheio} I={PaintBucket} />}
                {fiosEsc.length > 0 && (
                  <>
                    <Risco />
                    <B r="Curva" on={() => fiosSel({ estilo: 'curva' })} lig={fiosEsc[0].estilo === 'curva'} I={Spline} />
                    <B r="Cotovelo" on={() => fiosSel({ estilo: 'cotovelo' })} lig={fiosEsc[0].estilo === 'cotovelo'} I={CornerDownRight} />
                    <B r="Reta" on={() => fiosSel({ estilo: 'reta' })} lig={fiosEsc[0].estilo === 'reta'} I={Waypoints} />
                    <B r="Seta na ponta" on={() => fiosSel({ seta: !fiosEsc[0].seta })} lig={fiosEsc[0].seta} I={ArrowRightFromLine} />
                    <B r="Tracejada" on={() => fiosSel({ tracejado: !fiosEsc[0].tracejado })} lig={fiosEsc[0].tracejado} I={SlidersHorizontal} />
                    {fiosEsc.length === 1 && !escolhidos.length && <input value={fiosEsc[0].rotulo} onChange={(e) => fiosSel({ rotulo: e.target.value.slice(0, 300) })} aria-label="Rótulo da ligação" placeholder="Rótulo" className="h-7 w-28 rounded-md border border-border bg-background px-2 text-xs outline-none focus:border-primary" />}
                    <Risco />
                  </>
                )}
                {unico && <B r="Ramo: cartão novo já ligado (Tab)" on={() => ramo(unico.id, null)} I={GitBranchPlus} />}
                {escolhidos.length > 0 && (
                  <>
                    <B r="Duplicar (Ctrl+D)" on={duplicar} I={Copy} cl="max-sm:order-[-1]" />
                    <B r="Trazer para a frente" on={() => camada(true)} I={BringToFront} />
                    <B r="Mandar para trás" on={() => camada(false)} I={SendToBack} />
                  </>
                )}
                <B r="Apagar (Del)" on={apagar} I={Trash2} cl="max-sm:order-[-2]" />
              </>
            )}
          </Flutuante>
        )}

        <div data-painel className="absolute bottom-3 right-3 flex cursor-default items-center rounded-xl border border-border bg-card p-0.5 shadow-flutua">
          <B r="Afastar (Ctrl + roda)" on={() => zoom(1 / 1.2)} I={Minus} />
          <button type="button" title="Tamanho real" onClick={() => zoom(1 / vista.z)} className="w-12 text-center text-xs tabular-nums">{Math.round(vista.z * 100)}%</button>
          <B r="Aproximar (Ctrl + roda)" on={() => zoom(1.2)} I={Plus} />
          <B r="Ver tudo (Shift+1)" on={() => enquadrar()} I={Maximize} />
        </div>
      </div>
      {exportar && <DialogoExportar titulo={doc.title} cena={cena} selecao={selExport} onFechar={() => setExportar(false)} />}
    </div>
  )
}

// ---- texto em edição: o textarea em foco, com o desfazer nativo do campo
function cercar(marca: string) {
  const a = document.activeElement
  if (!(a instanceof HTMLTextAreaElement)) return
  const { selectionStart: i, selectionEnd: f } = a
  const t = a.value.slice(i, f)
  const m = marca.length
  // Já está marcado (por fora ou por dentro da seleção): tira.
  const soUm = (x: string) => marca !== '*' || !x.includes('**')
  if (a.value.slice(i - m, i) === marca && a.value.slice(f, f + m) === marca && i >= m && soUm(a.value.slice(Math.max(0, i - 2), i))) {
    a.setSelectionRange(i - m, f + m)
    document.execCommand('insertText', false, t)
    return a.setSelectionRange(i - m, f - m)
  }
  if (t.length > 2 * m && t.startsWith(marca) && t.endsWith(marca) && soUm(t.slice(0, 2))) {
    document.execCommand('insertText', false, t.slice(m, -m))
    return a.setSelectionRange(i, f - 2 * m)
  }
  document.execCommand('insertText', false, marca + t + marca)
  a.setSelectionRange(i + marca.length, i + marca.length + t.length)
}
function prefixo(p: string) {
  const a = document.activeElement
  if (!(a instanceof HTMLTextAreaElement)) return
  if (a.getAttribute('aria-label') === 'Título') return avisar('Clique no texto do cartão para usar listas')
  const ini = a.value.lastIndexOf('\n', a.selectionStart - 1) + 1
  const q = a.value.indexOf('\n', a.selectionEnd)
  const fim = q < 0 ? a.value.length : q
  const limpas = a.value.slice(ini, fim).split('\n').map((l) => ({ l, nu: l.replace(/^([-•*?>#]|\d{1,3}[.)])\s+/, '') }))
  const tira = p !== '1. ' && limpas.every(({ l }) => l.startsWith(p))
  a.setSelectionRange(ini, fim)
  document.execCommand('insertText', false, limpas.map(({ nu }, i) => (tira ? nu : (p === '1. ' ? `${i + 1}. ` : p) + nu)).join('\n'))
}

const Risco = () => <span className="mx-0.5 h-5 w-px shrink-0 bg-border" />
/** Botão das barras: não rouba o foco do texto em edição. */
function B({ r, on, off, lig, I, lado, cl = '' }: { cl?: string; r: string; on: () => void; off?: boolean; lig?: boolean; I: typeof Hand; lado?: 'direita' }) {
  return (
    <Dica texto={r} lado={lado}>
      <button type="button" aria-label={r} aria-pressed={lig} disabled={off} onMouseDown={(e) => e.preventDefault()} onClick={on} className={`grid size-8 shrink-0 place-items-center rounded-lg transition-colors disabled:opacity-30 ${cl} ${lig ? 'bg-primary-tinta text-primary' : 'text-texto-2 hover:bg-elevado hover:text-foreground'}`}>
        <I className="size-4" />
      </button>
    </Dica>
  )
}
/** Barra da seleção: acima dela, ou abaixo se não couber; nunca sai do quadro. */
function Flutuante({ caixa, quadro, folga, children }: { folga: number; caixa: { left: number; top: number; width: number; height: number }; quadro: React.RefObject<HTMLDivElement | null>; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    const q = quadro.current
    if (!el || !q) return
    if (q.clientWidth < 640) return void el.removeAttribute('style') // celular: fixa embaixo, pelas classes
    const cima = caixa.top - el.offsetHeight - folga
    const baixo = caixa.top + caixa.height + folga
    const topo = cima >= 8 ? cima : baixo + el.offsetHeight <= q.clientHeight - 8 ? baixo : 8
    el.style.left = `${limitar(caixa.left + caixa.width / 2 - el.offsetWidth / 2, 62, Math.max(62, q.clientWidth - el.offsetWidth - 8))}px`
    el.style.top = `${topo}px`
  })
  return (
    <div ref={ref} data-painel role="toolbar" aria-label="Seleção" onMouseDown={(e) => (e.target as HTMLElement).closest('button') && e.preventDefault()} className="max-sm:pr-8 max-sm:[mask-image:linear-gradient(to_right,#000_86%,transparent)] absolute flex w-max max-w-[calc(100%-4.5rem)] cursor-default flex-wrap items-center gap-0.5 rounded-xl border border-border bg-card p-1 shadow-flutua max-sm:inset-x-2 max-sm:bottom-14 max-sm:w-auto max-sm:max-w-none max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:[scrollbar-width:none]">
      {children}
    </div>
  )
}
