import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export function Modal({ titulo, children, onFechar, largura = 'max-w-md' }: { titulo: string; children: ReactNode; onFechar: () => void; largura?: string }) {
  const caixa = useRef<HTMLDivElement>(null)
  const fechar = useRef(onFechar)
  fechar.current = onFechar
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    if (!caixa.current?.contains(document.activeElement)) caixa.current?.focus()
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fechar.current()
      if (e.key !== 'Tab' || !caixa.current) return
      const f = [...caixa.current.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,a[href],iframe')]
      const [i, u] = [f[0], f[f.length - 1]]
      if (e.shiftKey ? document.activeElement === i || document.activeElement === caixa.current : document.activeElement === u) {
        e.preventDefault()
        ;(e.shiftKey ? u : i)?.focus()
      }
    }
    window.addEventListener('keydown', h)
    return () => {
      window.removeEventListener('keydown', h)
      // Quem abriu a janela pode ter sumido (item de menu): o foco não fica perdido.
      const volta = antes?.isConnected && antes !== document.body ? antes : document.querySelector<HTMLElement>('[data-lousa],[data-conta]')
      volta?.focus({ preventScroll: true })
    }
  }, [])
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3" onClick={onFechar} role="presentation">
      <div ref={caixa} tabIndex={-1} role="dialog" aria-modal="true" aria-label={titulo} className={`surge max-h-full w-full overflow-y-auto ${largura} rounded-xl border border-border bg-card p-4 shadow-flutua outline-none`} onClick={(e) => e.stopPropagation()}>
        <h2 className="text-[0.9375rem] font-semibold">{titulo}</h2>
        {children}
      </div>
    </div>,
    document.body,
  )
}
