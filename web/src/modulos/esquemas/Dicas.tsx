// O botão Dicas (22/12/2026, pedido do Fabricio): um esquema de verdade, desenhado pela própria Cena, que mostra o que
// digitar e como fica. "Abrir uma cópia" leva o mesmo desenho para a lista, para mexer nele.
import { CopyPlus } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTemaEfetivo } from '../../nucleo/prefs'
import { uid } from '../../nucleo/util'
import { Modal } from '../../ui/Modal'
import { CSS_CENA, Cena } from './Cena'
import { useMesaEscura } from './mesa'
import { caixaDe, novoFio, novoNo, organizar, uniao, type Cor, type Esquema, type Forma, type No, type Tams } from './tipos'

function montar(): Esquema {
  const centro = novoNo('centro', { x: 520, y: 700, w: 300, rotulo: 'Dicas', titulo: 'O começo da linha define o formato', texto: 'duplo clique em um elemento para escrever' })
  let numero = 0
  const cartao = (lado: 'e' | 'd', y: number, cor: Cor, titulo: string, texto: string) => novoNo('cartao', { x: lado === 'e' ? 0 : 940, y, w: 420, cor, numero: String(++numero), titulo, texto })
  const cs = [
    cartao('e', 0, 'azul', 'Títulos e números', '- Título solto na lousa: tecla `T` e clique.\n- Título do cartão: a primeira linha dele.\n# Subtítulo dentro do cartão\n- Digite `# Subtítulo dentro do cartão`\n- A bola numerada segue a conta sozinha. Para mudar ou tirar, use o campo **nº** na barra do cartão.'),
    cartao('e', 1, 'teal', 'Etapas (breadcrumbs)', '> Ponto 1 > Ponto 2 > Ponto 3\n- Digite `> Ponto 1 > Ponto 2 > Ponto 3`\n> Pedido > !Aprovação > Entrega\n- O `!` destaca a etapa: `> Pedido > !Aprovação > Entrega`'),
    cartao('e', 2, 'verde', 'Listas', '- Item com bolinha: digite `- item`\n? Pergunta em aberto: digite `? pergunta`\n1. Primeiro passo: digite `1. passo`\n2. O Enter continua a lista e a numeração\n3. Enter em um item vazio sai da lista'),
    cartao('e', 3, 'roxo', 'Destaque no texto', '- **Negrito**: digite `**negrito**`\n- *Itálico*: digite `*itálico*`\n- `Código`: ponha entre acentos graves\n- Ou selecione o texto e use a barra que aparece.'),
    cartao('d', 0, 'laranja', 'Ligar elementos', '- `Tab` com um elemento selecionado cria outro já ligado.\n- Arraste o **+** da borda até outro elemento.\n- Clique na linha para mudar cor, seta, traço ou pôr um **rótulo**.'),
    cartao('d', 1, 'rosa', 'Alinhar', '- Selecione vários com `Shift` + clique, ou arrastando em volta.\n- A barra alinha por **topo, meio, base, esquerda, centro e direita**.\n- Ela também iguala espaço, largura e altura.\n- Um elemento só se alinha pelo vizinho mais próximo.'),
    cartao('d', 2, 'ambar', 'Organizar a lousa', '- **Organizar**, no topo, arruma tudo em volta da ideia central.\n- **Área**, tecla `A`, agrupa: o que está dentro anda junto.\n- **Clara, Branca, Escura** mudam a mesa e o PNG.'),
    cartao('d', 3, 'vermelho', 'Atalhos', '- `Alt+N` novo · `Ctrl+E` exportar PNG\n- `Ctrl+Z` desfaz · `Ctrl+Y` refaz\n- `Ctrl+D` duplica · `Del` apaga\n- `Espaço` + arrastar move a lousa · `Ctrl` + roda dá zoom\n- `Shift+1` mostra tudo'),
  ]
  const forma = (x: number, f: Forma, cor: Cor, texto: string, h = 90, cheio = false) => novoNo('forma', { x, y: 2060 + (130 - h) / 2, w: 190, h, forma: f, cor, texto, cheio })
  const soltos: No[] = [
    novoNo('titulo', { x: 0, y: 2000, w: 1360, tam: 22, texto: 'Formas: aperte a tecla e clique na lousa' }),
    forma(0, 'retangulo', 'azul', '**Retângulo**\ntecla R'),
    forma(230, 'pilula', 'teal', '**Pílula**\ntecla P', 70, true),
    forma(460, 'elipse', 'verde', '**Elipse**\ntecla O'),
    forma(690, 'losango', 'laranja', '**Decisão**\ntecla D', 130),
    novoNo('nota', { x: 920, y: 2076, w: 200, cor: 'ambar', texto: '**Nota adesiva**\ntecla N, ou cole um texto na lousa' }),
    novoNo('numero', { x: 1160, y: 2105, numero: '9', cor: 'rosa' }),
    novoNo('texto', { x: 1212, y: 2102, w: 150, texto: '**Número**\ntecla M' }),
  ]
  const agora = new Date().toISOString()
  return { id: uid(), title: 'Dicas dos esquemas', nos: [centro, ...cs, ...soltos], fios: cs.map((c) => novoFio(centro.id, c.id, { cor: c.cor })), fundo: 'claro', createdAt: agora, updatedAt: agora, lastAccessedAt: agora }
}

const nada = () => {}
const vazio = new Set<string>()

export function DialogoDicas({ onCopiar, onFechar }: { onCopiar: (e: Esquema) => void; onFechar: () => void }) {
  const escuro = useTemaEfetivo() === 'escuro'
  const mesa = useMesaEscura()
  const [doc, setDoc] = useState(montar)
  const [tams, setTams] = useState<Tams | null>(null)
  const [larg, setLarg] = useState(0)
  const caixa = useRef<HTMLDivElement>(null)
  const e = useMemo<Esquema>(() => ({ ...doc, fundo: escuro ? 'escuro' : 'claro' }), [doc, escuro])

  // As alturas saem do conteúdo: mede uma vez, arruma as colunas e só então mostra.
  useLayoutEffect(() => {
    const t: Tams = {}
    caixa.current!.querySelectorAll<HTMLElement>('[data-no]').forEach((n) => (t[n.dataset.no!] = { w: n.offsetWidth, h: n.offsetHeight }))
    setTams(t)
    setDoc((d) => organizar(d, t) ?? d)
    const ob = new ResizeObserver(([x]) => setLarg(x.contentRect.width))
    ob.observe(caixa.current!)
    return () => ob.disconnect()
  }, [])

  const u = uniao(e.nos.map((n) => caixaDe(n, tams ?? {})))!
  const M = 28
  const z = larg ? Math.min(1.15, larg / (u.w + M * 2)) : 1
  return (
    <Modal titulo="Dicas dos esquemas" onFechar={onFechar} largura="max-w-[88rem]">
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <p className="mr-auto text-xs text-muted-foreground">Isto é um esquema feito aqui: cada item mostra o que digitar e como fica.</p>
        <button type="button" onClick={() => onCopiar({ ...e, id: uid() })} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium hover:bg-elevado">
          <CopyPlus className="size-3.5" /> Abrir uma cópia para mexer
        </button>
        <button type="button" autoFocus onClick={onFechar} className="h-8 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary-forte">
          Entendi
        </button>
      </div>
      <style>{CSS_CENA}</style>
      <div ref={caixa} tabIndex={0} aria-label="Esquema de dicas" className="mt-3 max-h-[calc(100vh-9rem)] overflow-y-auto overflow-x-hidden rounded-lg border border-border">
        <div className="esq pointer-events-none relative w-full overflow-hidden" data-fundo={e.fundo} style={{ ...(escuro ? mesa : {}), height: (u.h + M * 2) * z, visibility: tams && larg ? undefined : 'hidden' }}>
          <div className="esq-mundo" style={{ transform: `translate(${Math.max(0, (larg - (u.w + M * 2) * z) / 2)}px,0) scale(${z}) translate(${M - u.x}px,${M - u.y}px)` }}>
            <Cena e={e} tams={tams ?? {}} editando={null} selFios={vazio} onTexto={nada} />
          </div>
        </div>
      </div>
    </Modal>
  )
}
