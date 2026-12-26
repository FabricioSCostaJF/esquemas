// A cena da lousa: o DOM que aparece na tela é o mesmo que vira PNG (png.ts clona o `.esq-mundo`). Por isso o
// CSS é próprio, em texto, sem Tailwind e sem fonte de arquivo. `data-ui` = só da tela, fica fora da foto.
import { memo, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { corDe, hexDe, tinta, tracar, caixaDe, type Esquema, type No, type Tams } from './tipos'

export const CSS_CENA = `
.esq{--fundo:#f6f8fb;--cartao:#fff;--texto:#334155;--forte:#0f172a;--sub:#64748b;--sombra:0 1px 2px rgba(15,23,42,.05),0 10px 28px rgba(15,23,42,.08);--codigo:#eef2f7;--seta:#94a3b8;
background:var(--fundo);color:var(--texto);font-family:'Segoe UI',system-ui,sans-serif;font-size:15px;line-height:1.5;text-align:left}
.esq[data-fundo=branco]{--fundo:#fff}
.esq[data-fundo=escuro]{--fundo:#0f141b;--cartao:#19202b;--texto:#c6cfdb;--forte:#f1f5f9;--sub:#94a0b2;--sombra:0 1px 2px rgba(0,0,0,.4),0 12px 30px rgba(0,0,0,.35);--codigo:#273142;--seta:#66728a}
.esq *{box-sizing:border-box;margin:0;padding:0}
.esq-mundo{position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0}
.esq-no{position:absolute;overflow-wrap:anywhere}
.esq-svg{position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible}
.esq-frot{position:absolute;width:max-content;max-width:240px;transform:translate(-50%,-50%);background:var(--fundo);border-radius:7px;padding:2px 9px;font-size:13px;font-weight:600;text-align:center}
.esq strong{color:var(--forte);font-weight:700}
.esq code{font-family:Consolas,'Cascadia Mono',monospace;font-size:.86em;background:var(--codigo);color:var(--forte);padding:1px 5px;border-radius:4px}
.esq-cartao{background:var(--cartao);border-radius:14px;border-top:6px solid var(--c);box-shadow:var(--sombra);padding:16px 20px 20px}
.esq-cab{display:flex;align-items:center;gap:10px;margin-bottom:9px}
.esq-bola{flex-shrink:0;min-width:28px;height:28px;padding:0 6px;border-radius:14px;background:var(--c);color:#fff;font-size:15px;font-weight:700;line-height:28px;text-align:center}
.esq-ct{flex:1;min-width:0;font-size:19px;font-weight:700;line-height:1.25;color:var(--l)}
.esq-corpo>*+*{margin-top:8px}
.esq-corpo h4{font-size:15px;font-weight:700;color:var(--forte)}
.esq-corpo ul{list-style:none}
.esq-corpo li{position:relative;padding-left:18px}
.esq-corpo li+li{margin-top:6px}
.esq-corpo li>i{position:absolute;left:2px;top:.5em;width:7px;height:7px;border-radius:50%;background:var(--c);opacity:.75}
.esq-corpo li>b{position:absolute;left:1px;top:0;color:var(--l);font-weight:800}
.esq-corpo .num li{padding-left:26px}
.esq-fluxo{display:flex;flex-wrap:wrap;align-items:center;gap:9px 8px}
.esq-etapa{padding:5px 10px;border-radius:9px;background:var(--t);color:var(--l);font-size:14px;font-weight:600;line-height:1.35}
.esq-etapa.on,.esq-etapa.on strong{background:var(--c);color:#fff}
.esq-fluxo>span{color:var(--seta)}
.esq-centro{background:var(--c);border-radius:20px;padding:26px 28px 27px;text-align:center;color:#fff;box-shadow:0 14px 34px rgba(15,39,68,.26)}
.esq-centro strong{color:#fff}
.esq-cr{font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#fff;opacity:.72;margin-bottom:9px}
.esq-cti{font-size:25px;font-weight:700;line-height:1.25}
.esq-cc{margin-top:11px;font-size:15px;font-style:italic;opacity:.88}
.esq-titulo{color:var(--l);font-weight:700;line-height:1.2;letter-spacing:-.01em}
.esq-titulo strong{color:inherit;font-weight:800}
.esq-texto{color:var(--l)}
.esq-nota{min-height:96px;border-radius:4px 4px 16px 4px;background:var(--nota);color:var(--forte);padding:14px 16px;box-shadow:var(--sombra)}
.esq-forma{display:grid;place-items:center;text-align:center;color:var(--forte);font-weight:500;padding:12px 18px}
.esq-forma>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.esq-forma>div{position:relative;width:100%}
.esq-forma[data-forma=losango]{padding:12% 20%}
.esq-forma[data-forma=elipse]{padding:9% 12%}
.esq-forma[data-cheio]{color:#fff}
.esq-forma[data-cheio] strong{color:#fff}
.esq-numero{height:40px;border-radius:20px;background:var(--c);color:#fff;font-size:19px;font-weight:700;line-height:40px;text-align:center;overflow:hidden}
.esq-moldura{border:2px dashed var(--c);border-radius:18px;background:var(--m)}
.esq-mt{position:absolute;left:18px;top:12px;right:18px;font-size:16px;font-weight:700;color:var(--l)}
.esq-campo{display:block;width:100%;field-sizing:content;resize:none;border:0;outline:0;background:rgba(127,150,190,.13);border-radius:5px;box-shadow:0 0 0 4px rgba(127,150,190,.13);font:inherit;color:inherit;text-align:inherit;letter-spacing:inherit;text-transform:inherit;line-height:inherit;overflow:hidden;min-height:1.3em}
.esq-campo::placeholder{color:inherit;opacity:.45}
`

/** **negrito**, *itálico* e `código` → nós React (o React escapa o resto). */
export function inline(t: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\*([^*\s](?:[^*]*[^*\s])?)\*/g
  let i = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(t))) {
    if (m.index > i) out.push(t.slice(i, m.index))
    if (m[1] !== undefined) out.push(<strong key={m.index}>{inline(m[1])}</strong>)
    else if (m[2] !== undefined) out.push(<code key={m.index}>{m[2]}</code>)
    else out.push(<em key={m.index}>{m[3]}</em>)
    i = re.lastIndex
  }
  if (i < t.length) out.push(t.slice(i))
  return out
}
const Linhas = ({ t }: { t: string }) => (
  <>
    {t.split('\n').map((l, i) => (
      <div key={i}>{l ? inline(l) : '\u00a0'}</div>
    ))}
  </>
)

type Tipo = 'li' | 'perg' | 'num' | 'fluxo' | 'h' | 'p'
function ler(l: string): { tipo: Tipo; t: string; n?: string } {
  let m: RegExpExecArray | null
  if ((m = /^[-•*]\s+(.*)$/.exec(l))) return { tipo: 'li', t: m[1] }
  if ((m = /^\?\s+(.*)$/.exec(l))) return { tipo: 'perg', t: m[1] }
  if ((m = /^(\d{1,3})[.)]\s+(.*)$/.exec(l))) return { tipo: 'num', t: m[2], n: m[1] }
  if ((m = /^[>→]\s*(.*)$/.exec(l))) return { tipo: 'fluxo', t: m[1] }
  if ((m = /^#+\s+(.*)$/.exec(l))) return { tipo: 'h', t: m[1] }
  return { tipo: 'p', t: l }
}
/** O corpo do cartão: cada linha diz o que é pelo começo (ver tipos.ts). */
function Corpo({ texto }: { texto: string }) {
  const grupos: { tipo: Tipo; itens: { t: string; n?: string }[] }[] = []
  for (const bruta of texto.split('\n')) {
    const l = bruta.trim()
    if (!l) continue
    const { tipo, t, n } = ler(l)
    const g = grupos[grupos.length - 1]
    if (g && g.tipo === tipo && ['li', 'perg', 'num'].includes(tipo)) g.itens.push({ t, n })
    else grupos.push({ tipo, itens: [{ t, n }] })
  }
  if (!grupos.length) return null
  return (
    <div className="esq-corpo">
      {grupos.map((g, i) => {
        if (g.tipo === 'p') return <p key={i}>{inline(g.itens[0].t)}</p>
        if (g.tipo === 'h') return <h4 key={i}>{inline(g.itens[0].t)}</h4>
        if (g.tipo === 'fluxo') {
          const et = g.itens[0].t.split(/[>→]/).map((x) => x.trim()).filter(Boolean)
          return (
            <div key={i} className="esq-fluxo">
              {et.flatMap((x, j) => [
                ...(j ? [<span key={`s${j}`}>→</span>] : []),
                <div key={j} className={`esq-etapa${x.startsWith('!') ? ' on' : ''}`}>
                  {inline(x.replace(/^!\s*/, ''))}
                </div>,
              ])}
            </div>
          )
        }
        return (
          <ul key={i} className={g.tipo}>
            {g.itens.map((x, j) => (
              <li key={j}>
                {g.tipo === 'li' ? <i /> : <b>{g.tipo === 'perg' ? '?' : `${x.n}.`}</b>}
                {inline(x.t)}
              </li>
            ))}
          </ul>
        )
      })}
    </div>
  )
}

/** Enter num item de lista abre o próximo; num item vazio, sai da lista. */
function continuarLista(e: KeyboardEvent<HTMLTextAreaElement>) {
  if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.nativeEvent.isComposing) return
  const a = e.currentTarget
  if (a.selectionStart !== a.selectionEnd) return
  const ini = a.value.lastIndexOf('\n', a.selectionStart - 1) + 1
  const linha = a.value.slice(ini, a.selectionStart)
  const m = /^([-•*?]|(\d{1,3})([.)]))\s+/.exec(linha)
  if (!m) return
  e.preventDefault()
  if (linha.length === m[0].length) {
    a.setSelectionRange(ini, a.selectionStart)
    document.execCommand('delete')
  } else document.execCommand('insertText', false, `\n${m[2] ? `${Number(m[2]) + 1}${m[3]}` : m[1]} `)
}

function Campo({ v, mudar, rotulo, foco, lista }: { v: string; mudar: (v: string) => void; rotulo: string; foco?: 'tudo' | 'fim'; lista?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const a = ref.current
    if (!a || !foco) return
    a.focus({ preventScroll: true })
    // Elemento novo: o texto de exemplo fica selecionado, mas a marca de lista ("- ") fica, para já sair escrevendo um item.
    const marca = lista ? (/^([-•*?]|\d{1,3}[.)])\s+/.exec(a.value)?.[0].length ?? 0) : 0
    a.setSelectionRange(foco === 'tudo' ? marca : a.value.length, a.value.length)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return <textarea ref={ref} className="esq-campo" rows={1} maxLength={20000} value={v} aria-label={rotulo} placeholder={rotulo} spellCheck={false} onChange={(e) => mudar(e.target.value)} onKeyDown={lista ? continuarLista : undefined} />
}

export type CampoNo = 'titulo' | 'texto' | 'rotulo' | 'numero'
interface PropsNo {
  n: No
  escuro: boolean
  /** null = leitura; 'tudo' = recém-criado (texto selecionado); 'fim' = editando. */
  edita: null | 'tudo' | 'fim' | 'corpo'
  onTexto: (id: string, k: CampoNo, v: string) => void
}

const NoDaCena = memo(function NoDaCena({ n, escuro, edita, onTexto }: PropsNo) {
  const hex = hexDe(n.cor, escuro)
  const estilo = {
    left: n.x,
    top: n.y,
    width: n.w,
    minHeight: n.h || undefined,
    fontSize: n.tipo === 'titulo' || n.tipo === 'texto' ? n.tam : undefined,
    '--c': hex,
    '--l': escuro ? corDe(n.cor).letra : hex,
    '--t': tinta(hex, escuro ? 0.3 : 0.1),
    '--m': tinta(hex, escuro ? 0.12 : 0.05),
    '--nota': `color-mix(in srgb, ${hex} ${escuro ? 38 : 24}%, ${escuro ? 'var(--cartao)' : '#fff'})`,
  } as CSSProperties
  const campo = (k: CampoNo, rotulo: string, foco = false, lista = false) => <Campo v={n[k]} rotulo={rotulo} lista={lista} foco={foco && edita ? (edita === 'tudo' ? 'tudo' : 'fim') : undefined} mudar={(v) => onTexto(n.id, k, v)} />
  let dentro: ReactNode
  switch (n.tipo) {
    case 'cartao':
      dentro = (
        <>
          {(n.numero || n.titulo || edita) && (
            <div className="esq-cab">
              {n.numero && <span className="esq-bola">{n.numero}</span>}
              <div className="esq-ct">{edita ? campo('titulo', 'Título', edita !== 'corpo') : inline(n.titulo)}</div>
            </div>
          )}
          {edita ? campo('texto', 'Texto: - item, ? pergunta, > etapa > etapa', edita === 'corpo', true) : <Corpo texto={n.texto} />}
        </>
      )
      break
    case 'centro':
      dentro = (
        <>
          {(edita || n.rotulo) && <div className="esq-cr">{edita ? campo('rotulo', 'Rótulo') : n.rotulo}</div>}
          <div className="esq-cti">{edita ? campo('titulo', 'Ideia principal', true) : <Linhas t={n.titulo} />}</div>
          {(edita || n.texto) && <div className="esq-cc">{edita ? campo('texto', 'Citação (opcional)') : <Linhas t={n.texto} />}</div>}
        </>
      )
      break
    case 'nota':
      dentro = edita ? campo('texto', 'Anotação', true, true) : <Corpo texto={n.texto} />
      break
    case 'numero':
      dentro = edita ? campo('numero', '1', true) : n.numero
      break
    case 'moldura':
      dentro = <div className="esq-mt">{edita ? campo('titulo', 'Nome da área', true) : inline(n.titulo)}</div>
      break
    case 'forma':
      dentro = (
        <>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {n.forma === 'losango' && <polygon points="50,0 100,50 50,100 0,50" fill={n.cheio ? hex : 'var(--cartao)'} stroke={hex} strokeWidth={2.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
            {n.forma === 'elipse' && <ellipse cx={50} cy={50} rx={50} ry={50} fill={n.cheio ? hex : 'var(--cartao)'} stroke={hex} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />}
          </svg>
          <div>{edita ? campo('texto', 'Texto', true) : <Linhas t={n.texto} />}</div>
        </>
      )
      if (n.forma === 'retangulo' || n.forma === 'pilula') Object.assign(estilo, { background: n.cheio ? hex : 'var(--cartao)', border: `2.5px solid ${hex}`, borderRadius: n.forma === 'pilula' ? 999 : 14 })
      break
    default:
      dentro = edita ? campo('texto', n.tipo === 'titulo' ? 'Título' : 'Texto', true) : <Linhas t={n.texto} />
  }
  return (
    <div className={`esq-no esq-${n.tipo}`} data-no={n.id} data-forma={n.tipo === 'forma' ? n.forma : undefined} data-cheio={n.tipo === 'forma' && n.cheio ? '' : undefined} style={estilo}>
      {dentro}
    </div>
  )
})

export function Cena({ e, tams, editando, selFios, onTexto }: { e: Esquema; tams: Tams; editando: { id: string; novo: boolean; corpo?: boolean } | null; selFios: Set<string>; onTexto: PropsNo['onTexto'] }) {
  const escuro = e.fundo === 'escuro'
  const por = new Map(e.nos.map((n) => [n.id, n]))
  const no = (n: No) => <NoDaCena key={n.id} n={n} escuro={escuro} edita={editando?.id === n.id ? (editando.novo ? 'tudo' : editando.corpo ? 'corpo' : 'fim') : null} onTexto={onTexto} />
  const fios = e.fios.flatMap((f) => {
    const a = por.get(f.de)
    const b = por.get(f.para)
    return a && b ? [{ f, t: tracar(caixaDe(a, tams), caixaDe(b, tams), f.estilo, a.tipo === 'centro' || b.tipo === 'centro'), cor: hexDe(f.cor, escuro), letra: escuro ? corDe(f.cor).letra : hexDe(f.cor, false) }] : []
  })
  return (
    <>
      {e.nos.filter((n) => n.tipo === 'moldura').map(no)}
      <svg className="esq-svg">
        {fios.map(({ f, t, cor }) => (
          <g key={f.id} data-fio={f.id} data-de={f.de} data-para={f.para}>
            {selFios.has(f.id) && <path data-ui="" d={t.d} fill="none" stroke={cor} strokeWidth={11} strokeLinecap="round" opacity={0.25} />}
            <path d={t.d} fill="none" stroke={cor} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={f.tracejado ? '3 9' : undefined} opacity={0.75} />
            {f.seta && <polygon points={t.ponta} fill={cor} />}
            <path data-ui="" d={t.d} fill="none" stroke="transparent" strokeWidth={18} style={{ pointerEvents: 'stroke', cursor: 'pointer' }} />
          </g>
        ))}
      </svg>
      {fios.map(
        ({ f, t, letra }) =>
          f.rotulo && (
            <div key={f.id} className="esq-frot" data-fio={f.id} data-de={f.de} data-para={f.para} style={{ left: t.mx, top: t.my, color: letra }}>
              {f.rotulo}
            </div>
          ),
      )}
      {e.nos.filter((n) => n.tipo !== 'moldura').map(no)}
    </>
  )
}
