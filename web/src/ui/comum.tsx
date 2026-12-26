import { AlertCircle, Search, X } from 'lucide-react'
import { forwardRef, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-grid min-w-[1.35rem] place-items-center rounded-[0.3rem] border border-borda-forte bg-elevado px-1 font-sans text-2xs font-medium leading-[1.1rem] text-texto-2">
      {children}
    </kbd>
  )
}

/** Cabeçalho de cada ferramenta: ícone, título, subtítulo e ações à direita. */
export function Cabecalho(props: { icone: ReactNode; titulo: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex min-h-[3.75rem] shrink-0 items-center gap-3 border-b border-border px-5">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-tinta text-primary">{props.icone}</span>
      <div className="min-w-0">
        <h1 className="truncate text-[0.9375rem] font-semibold leading-tight">{props.titulo}</h1>
        {props.sub && <p className="truncate text-xs text-muted-foreground">{props.sub}</p>}
      </div>
      <div className="ml-auto flex items-center gap-2">{props.children}</div>
    </header>
  )
}

/** Campo de busca padrão. `data-busca` faz o Ctrl+F do app focar nele. */
export const Busca = forwardRef<
  HTMLInputElement,
  { valor: string; onChange: (v: string) => void; placeholder: string; className?: string; contagem?: ReactNode }
>(function Busca({ valor, onChange, placeholder, className = '', contagem }, ref) {
  return (
    <div
      className={`flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-2.5 transition-colors focus-within:border-primary/60 focus-within:ring-3 focus-within:ring-primary-tinta ${className}`}
    >
      <Search className="size-4 shrink-0 text-muted-foreground" />
      <input
        ref={ref}
        data-busca
        type="search"
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && valor) {
            e.stopPropagation()
            onChange('')
          }
        }}
        placeholder={placeholder}
        className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
      {contagem && valor && <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">{contagem}</span>}
      {valor && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="grid size-5 shrink-0 place-items-center rounded text-muted-foreground hover:bg-elevado hover:text-foreground"
          aria-label="Limpar busca"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  )
})

export function Banner({ msg, onClose }: { msg: string; onClose: () => void }) {
  return (
    <div className="flex items-start gap-2 border-b border-destructive/30 bg-perigo-tinta px-4 py-2 text-xs text-destructive" role="alert">
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0 flex-1">{msg}</span>
      <button type="button" onClick={onClose} className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100" aria-label="Fechar">
        <X className="size-3.5" />
      </button>
    </div>
  )
}

export function Vazio({ icone, titulo, children }: { icone: ReactNode; titulo: string; children?: ReactNode }) {
  return (
    <div className="grid h-full place-items-center p-8 text-center">
      <div className="max-w-xs">
        <div className="mx-auto grid size-12 place-items-center rounded-2xl border border-border bg-card text-muted-foreground">{icone}</div>
        <p className="mt-3 text-sm font-medium">{titulo}</p>
        {children && <div className="mt-1 text-xs leading-relaxed text-muted-foreground">{children}</div>}
      </div>
    </div>
  )
}

/** Botão só-ícone com dica. */
export function BotaoIcone(props: {
  rotulo: string
  onClick: () => void
  children: ReactNode
  ativo?: boolean
  perigo?: boolean
  disabled?: boolean
  className?: string
}) {
  return (
    <Dica texto={props.rotulo}>
      <button
        type="button"
        onClick={props.onClick}
        disabled={props.disabled}
        aria-label={props.rotulo}
        aria-pressed={props.ativo}
        className={`grid size-8 shrink-0 place-items-center rounded-lg transition-colors disabled:opacity-35 ${
          props.ativo
            ? 'bg-primary-tinta text-primary'
            : props.perigo
              ? 'text-muted-foreground hover:bg-perigo-tinta hover:text-destructive'
              : 'text-muted-foreground hover:bg-elevado hover:text-foreground'
        } ${props.className ?? ''}`}
      >
        {props.children}
      </button>
    </Dica>
  )
}

/** Dica flutuante (position: fixed, fora de qualquer overflow). */
export function Dica({
  texto,
  lado = 'baixo',
  ativa = true,
  children,
}: {
  texto: ReactNode
  lado?: 'direita' | 'baixo'
  ativa?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const mostrar = () => {
    if (!ativa || matchMedia('(hover: none)').matches) return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const el = ref.current?.firstElementChild as HTMLElement | null
      if (!el) return
      const r = el.getBoundingClientRect()
      setPos(lado === 'direita' ? { x: r.right + 10, y: r.top + r.height / 2 } : { x: r.left + r.width / 2, y: r.bottom + 6 })
    }, 280)
  }
  const esconder = () => {
    window.clearTimeout(timer.current)
    setPos(null)
  }

  return (
    <span ref={ref} className="contents" onMouseEnter={mostrar} onMouseLeave={esconder} onFocus={mostrar} onBlur={esconder} onMouseDown={esconder}>
      {children}
      {pos &&
        createPortal(
          <DicaBalao x={pos.x} y={pos.y} lado={lado}>
            {texto}
          </DicaBalao>,
          document.body,
        )}
    </span>
  )
}

function DicaBalao({ x, y, lado, children }: { x: number; y: number; lado: 'direita' | 'baixo'; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [dx, setDx] = useState(0)
  const [dy, setDy] = useState(0)
  useLayoutEffect(() => {
    // Não deixa a dica sair pela borda da janela.
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    if (r.right > window.innerWidth - 8) setDx(window.innerWidth - 8 - r.right)
    else if (r.left < 8) setDx(8 - r.left)
    // À direita: centrada na altura do alvo, sem passar da borda de cima nem da de baixo
    // (o botão de estado do menu mora colado na base). Sem transform: a animação `surge` o sobrescreve.
    if (lado === 'direita') {
      const topo = Math.min(Math.max(8, y - r.height / 2), window.innerHeight - 8 - r.height)
      setDy(topo - y)
    }
  }, [lado, y])
  return (
    <div
      ref={ref}
      role="tooltip"
      className="surge pointer-events-none fixed z-[60] whitespace-nowrap rounded-md border border-borda-forte bg-card px-2 py-1 text-xs text-foreground shadow-flutua"
      style={
        lado === 'direita'
          ? { left: x, top: y + dy }
          : { left: x + dx, top: y, transform: 'translateX(-50%)' }
      }
    >
      {children}
    </div>
  )
}
