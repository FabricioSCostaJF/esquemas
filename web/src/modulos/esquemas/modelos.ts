// Os pontos de partida do "Novo esquema". Textos neutros (vão dentro do .exe: nunca dado de cliente).
import { novoFio, novoNo, type Cor, type Esquema, type Fio, type Fundo, type No } from './tipos'
import { uid } from '../../nucleo/util'

export type Modelo = 'mapa' | 'fluxo' | 'branco'
export const MODELOS: { id: Modelo; nome: string; dica: string }[] = [
  { id: 'mapa', nome: 'Mapa com centro', dica: 'Ideia no meio, cartões numerados dos dois lados' },
  { id: 'fluxo', nome: 'Fluxo', dica: 'Etapas, decisão e setas' },
  { id: 'branco', nome: 'Em branco', dica: 'Lousa vazia' },
]

function mapa(): { nos: No[]; fios: Fio[] } {
  const centro = novoNo('centro', { x: 740, y: 380, rotulo: 'Tema central', titulo: 'A ideia principal em uma frase', texto: '“uma citação ou detalhe que explica o porquê”' })
  const cartao = (x: number, y: number, numero: string, cor: Cor, titulo: string, texto: string) => novoNo('cartao', { x, y, w: 580, numero, cor, titulo, texto })
  const cs = [
    cartao(48, 180, '1', 'azul', 'Onde entra no fluxo', '> 1 Receber > 2 Conferir > !3 Aprovar > 4 Entregar\n- **Passo 3:** é aqui que a mudança acontece.\n- O sistema chama `POST /pedidos/v1` e guarda o retorno.'),
    cartao(48, 480, '2', 'teal', 'O que já está claro', '- O cadastro continua **num lugar só**.\n- Vale para os dois canais; o primeiro é o mais crítico.'),
    cartao(1272, 120, '3', 'verde', 'O que já funciona', '- **Momento:** o envio sai logo depois da aprovação.\n- **Sem duplicar:** um registro por código.'),
    cartao(1272, 360, '4', 'laranja', 'Próximos passos', '- Mostrar este desenho ao time.\n- Combinar a data da entrega.'),
    cartao(1272, 600, '5', 'vermelho', 'Ainda em aberto', '? Quem aprova quando o responsável está fora?\n? O retorno vai por e-mail ou pelo sistema?'),
  ]
  return {
    nos: [
      novoNo('titulo', { x: 48, y: 20, w: 1400, texto: 'Título do mapa' }),
      novoNo('texto', { x: 48, y: 64, w: 1400, texto: 'Uma linha de contexto: de onde veio e para quem é.' }),
      centro,
      ...cs,
      novoNo('texto', { x: 48, y: 860, w: 1400, tam: 12, texto: 'Base: de onde saíram as informações.' }),
    ],
    fios: cs.map((c) => novoFio(centro.id, c.id, { cor: c.cor })),
  }
}

function fluxo(): { nos: No[]; fios: Fio[] } {
  const f = (x: number, y: number, w: number, h: number, forma: No['forma'], cor: Cor, texto: string, cheio = false) => novoNo('forma', { x, y, w, h, forma, cor, texto, cheio })
  const a = f(0, 130, 170, 64, 'pilula', 'marinho', 'Início', true)
  const b = f(260, 112, 220, 100, 'retangulo', 'azul', '**Receber** o pedido')
  const c = f(580, 82, 230, 160, 'losango', 'ambar', 'Está completo?')
  const d = f(920, 112, 220, 100, 'retangulo', 'verde', '**Aprovar** e avisar')
  const e = f(585, 340, 220, 90, 'retangulo', 'vermelho', '**Pedir** o que falta')
  const z = f(1240, 130, 170, 64, 'pilula', 'marinho', 'Fim', true)
  const s = (p: No, q: No, cor: Cor, rotulo = '') => novoFio(p.id, q.id, { cor, seta: true, rotulo, estilo: 'cotovelo' })
  return { nos: [novoNo('titulo', { x: 0, y: 0, w: 1100, texto: 'Título do fluxo' }), a, b, c, d, e, z], fios: [s(a, b, 'cinza'), s(b, c, 'cinza'), s(c, d, 'verde', 'Sim'), s(c, e, 'vermelho', 'Não'), s(d, z, 'cinza')] }
}

export function doModelo(m: Modelo, agora: string, fundo: Fundo = 'claro'): Esquema {
  const corpo = m === 'mapa' ? mapa() : m === 'fluxo' ? fluxo() : { nos: [], fios: [] }
  return { id: uid(), title: m === 'mapa' ? 'Novo mapa' : m === 'fluxo' ? 'Novo fluxo' : 'Nova lousa', ...corpo, fundo, createdAt: agora, updatedAt: agora, lastAccessedAt: agora }
}
