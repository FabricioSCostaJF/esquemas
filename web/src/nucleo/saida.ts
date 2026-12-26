// Quem tem gravação com espera (a lousa espera 400 ms) registra aqui como descarregar. Roda ao sair da página, ao
// trocar de aba (armazem.ts) e antes de o armazém mexer no que está aberto.
import { useEffect, useRef } from 'react'

const fns = new Set<() => void>()
export const descarregarTudo = () => fns.forEach((f) => f())

export function useAntesDeSair(fn: () => void) {
  const atual = useRef(fn)
  atual.current = fn
  useEffect(() => {
    const f = () => atual.current()
    fns.add(f)
    return () => void fns.delete(f)
  }, [])
}
