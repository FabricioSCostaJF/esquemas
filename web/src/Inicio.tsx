// Quem chega: o que é, os três pontos de partida e onde fica o que for criado.
import { FolderOpen } from 'lucide-react'
import { MODELOS, type Modelo } from './modulos/esquemas/modelos'

const L = ({ x, y, w = 30, h = 14, c }: { x: number; y: number; w?: number; h?: number; c: string }) => (
  <>
    <rect x={x} y={y} width={w} height={h} rx={2.5} className="fill-card" stroke="var(--borda-forte)" strokeWidth={0.6} />
    <rect x={x} y={y} width={w} height={2.2} rx={1.1} fill={c} />
    <rect x={x + 4} y={y + 5.4} width={w - 12} height={1.6} rx={0.8} fill={c} opacity={0.75} />
    <rect x={x + 4} y={y + 9} width={w - 8} height={1.4} rx={0.7} fill="var(--borda-forte)" />
  </>
)
const MINIATURA: Record<Modelo, React.ReactNode> = {
  mapa: (
    <>
      {[['#2563eb', 'M50 32C42 32 42 17 34 17'], ['#0d9488', 'M50 32C42 32 42 47 34 47'], ['#16a34a', 'M78 32C86 32 86 11 94 11'], ['#ea580c', 'M78 32H94'], ['#dc2626', 'M78 32C86 32 86 53 94 53']].map(([c, d]) => (
        <path key={d} d={d} fill="none" stroke={c} strokeWidth={1.3} opacity={0.8} />
      ))}
      <L x={4} y={10} c="#2563eb" />
      <L x={4} y={40} c="#0d9488" />
      <L x={94} y={4} c="#16a34a" />
      <L x={94} y={25} c="#ea580c" />
      <L x={94} y={46} c="#dc2626" />
      <rect x={49} y={22} width={30} height={20} rx={4} fill="#1f4a80" />
      <rect x={55} y={28.5} width={18} height={2} rx={1} fill="#fff" />
      <rect x={58} y={33.5} width={12} height={1.5} rx={0.75} fill="#fff" opacity={0.6} />
    </>
  ),
  fluxo: (
    <>
      <path d="M24 22H34M56 22H63M87 22H97M75 34V45" stroke="var(--texto-3)" strokeWidth={1.2} fill="none" />
      <rect x={4} y={16} width={20} height={12} rx={6} fill="#1f4a80" />
      <rect x={34} y={14} width={22} height={16} rx={3} fill="#2563eb" fillOpacity={0.18} stroke="#2563eb" />
      <path d="M75 9L87 22L75 35L63 22Z" fill="#c77700" fillOpacity={0.18} stroke="#c77700" />
      <rect x={97} y={14} width={26} height={16} rx={3} fill="#16a34a" fillOpacity={0.18} stroke="#16a34a" />
      <rect x={64} y={45} width={22} height={13} rx={3} fill="#dc2626" fillOpacity={0.18} stroke="#dc2626" />
    </>
  ),
  branco: (
    <>
      {Array.from({ length: 50 }, (_, i) => (
        <circle key={i} cx={9 + (i % 10) * 12.2} cy={8 + Math.floor(i / 10) * 12} r={0.8} fill="var(--borda-forte)" />
      ))}
      <path d="M64 25V39M57 32H71" stroke="var(--azul)" strokeWidth={1.8} strokeLinecap="round" />
    </>
  ),
}

export function CartoesModelo({ onCriar }: { onCriar: (m: Modelo) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {MODELOS.map((m) => (
        <button key={m.id} type="button" onClick={() => onCriar(m.id)} className="group flex items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-primary focus-visible:border-primary sm:flex-col sm:items-stretch">
          <svg viewBox="0 0 128 64" aria-hidden className="w-28 shrink-0 rounded-lg bg-background sm:w-full">
            {MINIATURA[m.id]}
          </svg>
          <span>
            <span className="block text-sm font-semibold">{m.nome}</span>
            <span className="mt-0.5 block text-xs text-texto-2">{m.dica}</span>
          </span>
        </button>
      ))}
    </div>
  )
}

export function Inicio({ logado, onCriar, onAbrirCopia, onEntrar }: { logado: boolean; onCriar: (m: Modelo) => void; onAbrirCopia: () => void; onEntrar?: () => void }) {
  return (
    <main className="min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center px-5 py-8">
        <h1 className="text-balance text-2xl font-bold leading-tight sm:text-[2rem]">Crie mapas e fluxos e baixe em PNG</h1>
        <p className="mt-2 max-w-[60ch] text-texto-2">
          Uma lousa livre com cartões numerados, setas, cores e guias para alinhar tudo.{' '}
          {logado ? 'O que você criar fica na sua conta.' : 'Não precisa de cadastro: o que você criar fica salvo neste navegador.'}
        </p>
        <h2 className="mb-2.5 mt-7 text-sm font-semibold">Comece por aqui</h2>
        <CartoesModelo onCriar={onCriar} />
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <button type="button" onClick={onAbrirCopia} className="inline-flex items-center gap-1.5 text-primary hover:underline">
            <FolderOpen className="size-4" /> Abrir uma cópia salva
          </button>
          {!logado && onEntrar && (
            <button type="button" onClick={onEntrar} className="text-primary hover:underline">
              Entrar para abrir em qualquer computador
            </button>
          )}
        </div>
        <Rodape className="mt-10" />
      </div>
    </main>
  )
}
export const Rodape = ({ className = '' }: { className?: string }) => (
  <p className={`flex gap-4 text-xs text-muted-foreground ${className}`}>
    <a href="/privacidade" className="hover:underline">Privacidade</a>
    <a href="/termos" className="hover:underline">Termos de uso</a>
  </p>
)
