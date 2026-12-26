// Avisos rápidos ("Copiado", "Link aberto"…) no rodapé da janela. Um de cada vez.
// Portal no <body> com z-[70]: por cima do modal e do leitor de anexos (z-60, também portais) e fora
// do #root, que fica `inert` com eles abertos (o aria-live de dentro calaria). 10/12/2026.
import { Check, AlertCircle } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'

type Acao = { rotulo: string; fazer: () => void }
type Aviso = { id: number; texto: string; tipo: 'ok' | 'erro'; acao?: Acao }
let lista: Aviso[] = []
let serie = 0
const ouvintes = new Set<() => void>()
const por = (l: Aviso[]) => {
  lista = l
  ouvintes.forEach((f) => f())
}
const tirar = (id: number) => por(lista.filter((a) => a.id !== id))

/** Um aviso novo troca o anterior, menos os que têm ação ("Desfazer"): esses ficam até o prazo deles. */
export function avisar(texto: string, tipo: Aviso['tipo'] = 'ok', duracao?: number, acao?: Acao) {
  const id = ++serie
  por([...lista.filter((a) => a.acao).slice(-3), { id, texto, tipo, acao }])
  window.setTimeout(() => tirar(id), duracao ?? (tipo === 'erro' ? 4200 : 1600))
}
export const limparAvisos = () => por([])

export function Avisos() {
  const l = useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => lista,
  )
  return createPortal(
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-5 max-sm:bottom-28 z-[70] flex flex-col items-center gap-2">
      {l.map((a) => (
        <div
          key={a.id}
          className="surge inline-flex items-center gap-2 mx-3 rounded-2xl border border-borda-forte bg-card px-4 py-2 text-sm text-foreground shadow-flutua"
        >
          {a.tipo === 'ok' ? (
            <Check className="size-4 shrink-0 text-sucesso" />
          ) : (
            <AlertCircle className="size-4 shrink-0 text-destructive" />
          )}
          <span>{a.texto}</span>
          {a.acao && (
            <button
              type="button"
              onClick={() => {
                a.acao!.fazer()
                tirar(a.id)
              }}
              className="pointer-events-auto -my-1 ml-1 h-8 shrink-0 rounded-lg px-2.5 font-semibold text-primary hover:bg-primary-tinta"
            >
              {a.acao.rotulo}
            </button>
          )}
        </div>
      ))}
    </div>,
    document.body,
  )
}
