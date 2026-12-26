// A mesa escura usa a paleta ESCURA escolhida em Configurações (mesmo com o app no claro). As cores vão como
// variáveis no elemento, e o png.ts as leva junto: o PNG sai no tom que aparece na tela.
import { useMemo } from 'react'
import { PALETA_PADRAO, estiloDaPaleta, paletaValida } from '../../nucleo/paletas'
import { usePref } from '../../nucleo/prefs'

/** A Lapidário escura (a base de styles.css, que não tem arquivo de paleta). */
const BASE: Record<string, string> = { '--fundo': '#0d0f13', '--cartao': '#161920', '--elevado': '#1c2029', '--borda': '#252a35', '--borda-forte': '#353c4b', '--texto': '#e6e9ef', '--texto-2': '#a2aaba', '--texto-3': '#6c7487' }

export function useMesaEscura(): Record<string, string> {
  const [id] = usePref<string>('paleta.escuro', PALETA_PADRAO)
  return useMemo(() => {
    const t = { ...BASE, ...estiloDaPaleta(paletaValida('escuro', id), 'escuro') }
    return { '--fundo': t['--fundo'], '--cartao': t['--elevado'], '--codigo': t['--borda-forte'], '--texto': t['--texto'], '--forte': '#ffffff', '--sub': t['--texto-2'], '--seta': t['--texto-3'], '--pontos': t['--borda-forte'] }
  }, [id])
}
