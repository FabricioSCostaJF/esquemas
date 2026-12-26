// Divisória arrastável entre dois boxes vizinhos — a mesma alça em todo o Lapidário.
//
// Mora no fluxo, entre os dois boxes (irmã de ambos), e ocupa espaço líquido zero: as margens
// negativas a deitam sobre a borda que já existe. Dois modos de medida:
//  - px      → `valor` é o tamanho em px de UM dos boxes (o fixo). `inverso` quando o box medido
//              fica depois da alça (ex.: lateral à direita: arrastar para a esquerda o alarga).
//  - fração  → `valor` é a parte (0..1) do box ANTERIOR na soma dos dois vizinhos; a régua é
//              medida no início do arraste a partir dos irmãos da própria alça.
// Duplo clique volta ao padrão; setas do teclado ajustam (Home = padrão). O tamanho fica nas
// preferências (`usePref`) de quem usa — a alça só anuncia o valor novo.
import { usePref } from '../nucleo/prefs'

type Props = {
  eixo?: 'x' | 'y'
  valor: number
  mudar: (v: number) => void
  min: number
  max: number
  padrao: number
  fracao?: boolean
  inverso?: boolean
  /** `vao`: a alça é a própria calha entre dois cartões (ocupa o espaço do gap). */
  vao?: boolean
  rotulo?: string
  className?: string
}

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

export function Divisoria({ eixo = 'x', valor, mudar, min, max, padrao, fracao, inverso, vao, rotulo = 'Redimensionar', className = '' }: Props) {
  const arredondar = (v: number) => (fracao ? Math.round(v * 1000) / 1000 : Math.round(v))
  const fixar = (v: number) => mudar(arredondar(limitar(v, min, max)))

  const agarrar = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    const alca = e.currentTarget
    alca.setPointerCapture(e.pointerId)
    const p0 = eixo === 'x' ? e.clientX : e.clientY
    const v0 = valor
    let regua = 1
    if (fracao) {
      const a = alca.previousElementSibling?.getBoundingClientRect()
      const b = alca.nextElementSibling?.getBoundingClientRect()
      regua = Math.max(1, eixo === 'x' ? (a?.width ?? 0) + (b?.width ?? 0) : (a?.height ?? 0) + (b?.height ?? 0))
    }
    const sinal = inverso ? -1 : 1
    const mover = (ev: PointerEvent) => fixar(v0 + (((eixo === 'x' ? ev.clientX : ev.clientY) - p0) * sinal) / regua)
    const soltar = () => {
      alca.removeEventListener('pointermove', mover)
      alca.removeEventListener('pointerup', soltar)
      alca.removeEventListener('pointercancel', soltar)
      document.body.classList.remove('lap-arrastando', `lap-arrastando-${eixo}`)
    }
    document.body.classList.add('lap-arrastando', `lap-arrastando-${eixo}`)
    alca.addEventListener('pointermove', mover)
    alca.addEventListener('pointerup', soltar)
    alca.addEventListener('pointercancel', soltar)
  }

  const teclas = (e: React.KeyboardEvent) => {
    const passo = (fracao ? 0.03 : 16) * (e.shiftKey ? 3 : 1)
    const menos = eixo === 'x' ? 'ArrowLeft' : 'ArrowUp'
    const mais = eixo === 'x' ? 'ArrowRight' : 'ArrowDown'
    let d = 0
    if (e.key === menos) d = -passo
    else if (e.key === mais) d = passo
    else if (e.key === 'Home') {
      e.preventDefault()
      return fixar(padrao)
    } else return
    e.preventDefault()
    fixar(valor + d * (inverso ? -1 : 1))
  }

  return (
    <div
      role="separator"
      aria-orientation={eixo === 'x' ? 'vertical' : 'horizontal'}
      aria-label={rotulo}
      aria-valuenow={fracao ? Math.round(valor * 100) : valor}
      tabIndex={0}
      title="Arraste para redimensionar · duplo clique volta ao padrão"
      className={`divisoria divisoria-${eixo}${vao ? ' divisoria-vao' : ''} ${className}`}
      onPointerDown={agarrar}
      onDoubleClick={() => fixar(padrao)}
      onKeyDown={teclas}
    >
      <span className="divisoria-pega" />
    </div>
  )
}

/** Tamanho lembrado de um box (px ou fração), em `lap.pref.div.<chave>`, já limitado ao intervalo. */
export function useTamanho(chave: string, padrao: number, min: number, max: number) {
  const [v, set] = usePref<number>(`div.${chave}`, padrao)
  const valor = typeof v === 'number' && Number.isFinite(v) ? limitar(v, min, max) : padrao
  return [valor, set as (n: number) => void, { min, max, padrao }] as const
}
