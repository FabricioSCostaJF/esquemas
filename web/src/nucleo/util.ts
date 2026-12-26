/** Sem acento e minúsculo — a busca do app inteiro compara assim. */
export const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Todos os termos (separados por espaço) aparecem no texto, em qualquer ordem. */
export function casa(texto: string, busca: string) {
  const termos = normal(busca).split(/\s+/).filter(Boolean)
  if (!termos.length) return true
  const alvo = normal(texto)
  return termos.every((t) => alvo.includes(t))
}

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

export function fmtData(iso: string | number) {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** "Hoje, 14:02", "Ontem, 09:10", "12/10, 18:00". */
export function quando(ms: number | string) {
  const d = new Date(ms)
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  const hoje = new Date()
  const dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const dif = Math.round((dia(hoje) - dia(d)) / 86_400_000)
  if (dif === 0) return `Hoje, ${hora}`
  if (dif === 1) return `Ontem, ${hora}`
  const data = d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    ...(d.getFullYear() !== hoje.getFullYear() && { year: 'numeric' }),
  })
  return `${data}, ${hora}`
}

export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

export const noTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
