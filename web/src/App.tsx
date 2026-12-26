import { Cloud, CloudOff, CloudUpload, CopyPlus, HardDrive, Lightbulb, Menu, Moon, PanelLeftClose, PanelLeftOpen, Plus, RefreshCw, Sun, Trash2, TriangleAlert, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DialogoEntrar, MenuConta } from './Conta'
import { CartoesModelo, Inicio } from './Inicio'
import { DialogoDicas } from './modulos/esquemas/Dicas'
import { Lousa, mesmaVista } from './modulos/esquemas/Lousa'
import { doModelo, type Modelo } from './modulos/esquemas/modelos'
import { corDe, type Esquema, type Fundo } from './modulos/esquemas/tipos'
import { abrirCopia, criar, excluir, iniciar, levarParaConta, quandoSeparar, restaurar, salvar, useArmazem } from './nucleo/armazem'
import { Avisos, avisar } from './nucleo/aviso'
import { gravarPref, lerPref, usePeleDoLapidario, usePref, useTemaEfetivo, type Tema } from './nucleo/prefs'
import { casa, plural, quando, uid } from './nucleo/util'
import { Banner, BotaoIcone, Busca, Kbd } from './ui/comum'
import { Divisoria, useTamanho } from './ui/Divisoria'
import { Modal } from './ui/Modal'

const textoDe = (e: Esquema) => [e.title, ...e.nos.flatMap((n) => [n.titulo, n.texto, n.rotulo]), ...e.fios.map((f) => f.rotulo)].join('\n')

export function Marca({ className = 'size-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <rect width="32" height="32" rx="8" fill="#14305a" />
      <path d="M16 16C11 16 12 9 8 9M16 16C21 16 20 9 24 9M16 16C21 16 20 23 24 23M16 16C11 16 12 23 8 23" fill="none" stroke="#8fb0e6" strokeWidth="1.6" />
      <rect x="4" y="6.2" width="8" height="5.6" rx="1.8" fill="#3b82f6" />
      <rect x="20" y="6.2" width="8" height="5.6" rx="1.8" fill="#22c55e" />
      <rect x="4" y="20.2" width="8" height="5.6" rx="1.8" fill="#14b8a6" />
      <rect x="20" y="20.2" width="8" height="5.6" rx="1.8" fill="#f97316" />
      <rect x="10.5" y="12.4" width="11" height="7.2" rx="2.2" fill="#fff" />
    </svg>
  )
}

/** O esquema aberto é de cada aba (sessionStorage); aba nova começa no último aberto. */
export const ABERTO = 'esq.aberto'
/** `fechar`: o que estiver aberto por cima (a lista do celular) fecha antes de o Voltar andar. */
function useAberto(fechar: { current: () => boolean }) {
  const [id, setId] = useState<string | null>(() => {
    try {
      const s = sessionStorage.getItem(ABERTO)
      if (s !== null) return s || null
    } catch {
      /* sem armazenamento */
    }
    return lerPref<string | null>('esquemas.ativo', null)
  })
  const idRef = useRef(id)
  idRef.current = id
  useEffect(() => {
    try {
      sessionStorage.setItem(ABERTO, id ?? '')
    } catch {
      /* segue sem lembrar */
    }
    gravarPref('esquemas.ativo', id)
    // O Voltar do navegador anda entre os esquemas abertos e o início.
    if (history.state?.esq === undefined) history.replaceState({ esq: id }, '')
    else if (history.state.esq !== id) history.pushState({ esq: id }, '')
  }, [id])
  useEffect(() => {
    const volta = (e: PopStateEvent) => {
      if (fechar.current()) history.pushState({ esq: idRef.current }, '')
      else if (e.state?.esq !== undefined) setId(e.state.esq)
    }
    window.addEventListener('popstate', volta)
    return () => window.removeEventListener('popstate', volta)
  }, [fechar])
  return [id, useCallback((v: string | null | ((a: string | null) => string | null)) => setId(v), [])] as const
}

function Situacao({ onEntrar }: { onEntrar: () => void }) {
  const { conta, nuvem, gravando, itens, contas } = useArmazem()
  if (!conta && !itens.length) return null
  const [I, t, dica, curto = t] = !conta
    ? [HardDrive, gravando ? 'Salvando…' : 'Salvo neste navegador', `Se você limpar os dados do navegador, perde os esquemas. ${contas ? 'Entre ou baixe' : 'Baixe'} uma cópia para garantir.`, gravando ? 'Salvando…' : 'Só aqui']
    : nuvem === 'em-dia' && !gravando
      ? [Cloud, 'Salvo na sua conta', 'Seus esquemas abrem em qualquer computador.', 'Na conta']
      : nuvem === 'sem-rede'
        ? [CloudOff, 'Sem internet: salvo aqui', 'Vai para a conta quando a conexão voltar. Não recarregue a página até lá.', 'Sem internet']
        : nuvem === 'expirada'
          ? [TriangleAlert, 'Entre de novo para salvar na conta', 'O que você fez está guardado neste navegador.', 'Entre de novo']
          : nuvem === 'erro'
            ? [TriangleAlert, 'Nem tudo foi para a conta', 'O que você fez está guardado neste navegador.', 'Falta enviar']
            : [RefreshCw, 'Salvando…', '']
  const alerta = nuvem === 'expirada' || nuvem === 'erro' || nuvem === 'sem-rede'
  const cls = `inline-flex min-w-0 items-center gap-1.5 text-xs ${alerta ? 'text-aviso' : 'text-muted-foreground'}`
  const dentro = (
    <>
      <I className="size-3.5 shrink-0" /> <span className="hidden truncate sm:inline">{t}</span>
      <span className="truncate sm:hidden">{curto}</span>
    </>
  )
  return nuvem === 'expirada' ? (
    <button type="button" onClick={onEntrar} title={dica} aria-label={t} className={`${cls} hover:underline`}>{dentro}</button>
  ) : (
    <button type="button" title={dica ? `${t}. ${dica}` : t} data-situacao={conta ? nuvem : 'local'} onClick={() => avisar(dica ? `${t}. ${dica}` : t, 'ok', 5000)} className={cls}><span role="status" className="inline-flex min-w-0 items-center gap-1.5">{dentro}</span></button>
  )
}

export default function App() {
  usePeleDoLapidario()
  const { pronto, conta, itens, erro, versoes, anonimos, contas } = useArmazem()
  const [, setTema] = usePref<Tema>('tema', 'sistema')
  const tema = useTemaEfetivo()
  const fecharLista = useRef((): boolean => false)
  const [abertoId, setAbertoId] = useAberto(fecharLista)
  const temLista = itens.length > 0 || (!!conta && anonimos > 0)
  const [semLista, setSemLista] = usePref<boolean>('esquemas.lista-oculta', false)
  const [gaveta, setGaveta] = useState(false)
  fecharLista.current = () => (gaveta && setGaveta(false), gaveta)
  const [larg, setLarg, lim] = useTamanho('esquemas.lista', 230, 190, 420)
  const [mesa] = usePref<Fundo>('esquemas.mesa', 'claro')
  const [busca, setBusca] = useState('')
  const [novo, setNovo] = useState(false)
  const [dicas, setDicas] = useState(false)
  const [entrando, setEntrando] = useState(false)
  const [erroFechado, setErroFechado] = useState<string | null>(null)
  const arquivo = useRef<HTMLInputElement>(null)
  // Mapa recém-criado: a Lousa arruma as colunas quando souber as alturas.
  const recem = useRef<string | null>(null)

  useEffect(() => {
    quandoSeparar((de, para) => setAbertoId((a) => (a === de ? (mesmaVista(de, para), para) : a)))
    void iniciar()
  }, [setAbertoId])
  useEffect(() => setErroFechado(null), [erro])

  const lista = useMemo(() => itens.filter((e) => !busca || casa(textoDe(e), busca)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [itens, busca])
  const aberto = itens.find((e) => e.id === abertoId) ?? null

  const abrir = (id: string) => {
    setAbertoId(id)
    setGaveta(false)
  }
  const nascer = (m: Modelo) => {
    const e = doModelo(m, new Date().toISOString(), ['claro', 'branco', 'escuro'].includes(mesa) ? mesa : 'claro')
    recem.current = m === 'mapa' ? e.id : null
    setNovo(false)
    criar([e])
    abrir(e.id)
    // Depois que a janela fecha e devolve o foco: quem usa teclado já começa na lousa.
    window.setTimeout(() => document.querySelector<HTMLElement>('[data-lousa]')?.focus({ preventScroll: true }), 60)
  }
  const duplicar = (e: Esquema) => {
    const agora = new Date().toISOString()
    const c = { ...structuredClone(e), id: uid(), title: `${e.title} (cópia)`, createdAt: agora, updatedAt: agora, lastAccessedAt: agora }
    criar([c])
    abrir(c.id)
  }
  const receberArquivo = async (f?: File) => {
    if (!f) return
    try {
      const l = await abrirCopia(f)
      abrir(l[0].id)
      avisar(`${plural(l.length, 'esquema aberto', 'esquemas abertos')} da cópia`, 'ok', 3000)
    } catch (e) {
      avisar(e instanceof Error ? e.message : String(e), 'erro')
    }
  }
  const apagar = (e: Esquema) => {
    const estava = e.id === abertoId
    excluir(e.id)
    avisar(`“${(e.title || 'Sem nome').slice(0, 40)}” excluído`, 'ok', 8000, { rotulo: 'Desfazer', fazer: () => (restaurar(e), estava && setAbertoId(e.id)) })
  }
  const trazer = () => void levarParaConta().then((n) => avisar(`${plural(n, 'esquema levado', 'esquemas levados')} para a conta`, 'ok', 3000))
  const abrirArquivo = () => arquivo.current?.click()

  useEffect(() => {
    // Ctrl+N é do navegador; aqui o atalho é Alt+N.
    const tecla = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.code !== 'KeyN' || document.querySelector('[role="dialog"]')) return
      e.preventDefault()
      setNovo(true)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  const painel = (movel: boolean) => (
    <>
      <div className="flex items-center gap-1 p-2">
        <Busca valor={busca} onChange={setBusca} placeholder="Buscar…" contagem={lista.length} className="min-w-0 flex-1" />
        <BotaoIcone rotulo={movel ? 'Fechar lista' : 'Esconder lista'} onClick={() => (movel ? setGaveta(false) : setSemLista(true))}>
          {movel ? <X className="size-4" /> : <PanelLeftClose className="size-4" />}
        </BotaoIcone>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {lista.map((e) => (
          <Item key={e.id} e={e} ativo={e.id === aberto?.id} onAbrir={() => abrir(e.id)} onDuplicar={() => duplicar(e)} onExcluir={() => apagar(e)} />
        ))}
        {!lista.length && <li className="px-3 py-10 text-center text-xs text-muted-foreground">{busca ? 'Nada encontrado.' : 'Nenhum esquema ainda.'}</li>}
      </ul>
      {conta && anonimos > 0 && (
        <button type="button" onClick={trazer} className="m-2 flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-left text-xs hover:bg-elevado">
          <CloudUpload className="size-4 shrink-0 text-primary" /> Trazer {plural(anonimos, 'esquema feito', 'esquemas feitos')} sem login
        </button>
      )}
    </>
  )

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3 sm:gap-3 sm:px-4">
        {temLista && (
          <button type="button" onClick={() => setGaveta(true)} aria-label="Meus esquemas" className="grid size-9 shrink-0 place-items-center rounded-lg text-texto-2 hover:bg-elevado md:hidden">
            <Menu className="size-5" />
          </button>
        )}
        <button type="button" onClick={() => setAbertoId(null)} title="Página inicial" className="flex shrink-0 items-center gap-2 rounded-md">
          <Marca />
          <span className="hidden text-[0.9375rem] font-semibold min-[430px]:inline">Esquemas</span>
        </button>
        <Situacao onEntrar={() => setEntrando(true)} />
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <BotaoIcone className="max-sm:hidden" rotulo={tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'} onClick={() => setTema(tema === 'escuro' ? 'claro' : 'escuro')}>
            {tema === 'escuro' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </BotaoIcone>
          <button type="button" onClick={() => setDicas(true)} title="Dicas: o que digitar e como fica" aria-label="Dicas" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-medium text-texto-2 hover:bg-elevado hover:text-foreground sm:px-3">
            <Lightbulb className="size-3.5" /> <span className="hidden sm:inline">Dicas</span>
          </button>
          <button type="button" onClick={() => setNovo(true)} title="Novo esquema (Alt+N)" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary-forte">
            <Plus className="size-3.5" /> Novo<span className="hidden sm:inline"> esquema</span>
          </button>
          <MenuConta onEntrar={() => setEntrando(true)} onAbrirCopia={abrirArquivo} escuro={tema === 'escuro'} onTema={() => setTema(tema === 'escuro' ? 'claro' : 'escuro')} />
        </div>
      </header>
      {erro && erro !== erroFechado && <Banner msg={erro} onClose={() => setErroFechado(erro)} />}
      <div className="relative flex min-h-0 flex-1">
        {temLista &&
          (semLista ? (
            <div className="hidden shrink-0 border-r border-border p-1.5 md:block">
              <BotaoIcone rotulo="Mostrar esquemas" onClick={() => setSemLista(false)}>
                <PanelLeftOpen className="size-4" />
              </BotaoIcone>
            </div>
          ) : (
            <div className="hidden shrink-0 md:flex">
              <aside aria-label="Meus esquemas" className="flex shrink-0 flex-col border-r border-border" style={{ width: larg }}>
                {painel(false)}
              </aside>
              <Divisoria valor={larg} mudar={setLarg} {...lim} rotulo="Largura da lista" />
            </div>
          ))}
        {gaveta && (
          <div className="absolute inset-0 z-20 bg-black/40 md:hidden" onClick={() => setGaveta(false)}>
            <aside aria-label="Meus esquemas" className="surge flex h-full w-[min(20rem,86%)] flex-col bg-background shadow-flutua" onClick={(e) => e.stopPropagation()}>
              {painel(true)}
            </aside>
          </div>
        )}
        {!pronto ? null : aberto ? (
          <main className="flex min-h-0 min-w-0 flex-1">
            <h1 className="sr-only">{aberto.title || 'Sem nome'}</h1>
            <Lousa key={`${aberto.id}:${versoes[aberto.id] ?? 0}`} inicial={aberto} organizarJa={recem.current === aberto.id && !versoes[aberto.id]} ativo onSalvar={salvar} />
          </main>
        ) : (
          <Inicio logado={!!conta} onCriar={nascer} onAbrirCopia={abrirArquivo} onEntrar={contas ? () => setEntrando(true) : undefined} />
        )}
      </div>
      {novo && (
        <Modal titulo="Novo esquema" onFechar={() => setNovo(false)} largura="max-w-2xl">
          <div className="mt-3">
            <CartoesModelo onCriar={nascer} />
          </div>
          <p className="mt-3 hidden text-xs text-muted-foreground sm:block">Atalho: <Kbd>Alt</Kbd> <Kbd>N</Kbd></p>
        </Modal>
      )}
      {dicas && (
        <DialogoDicas
          onFechar={() => setDicas(false)}
          onCopiar={(e) => {
            setDicas(false)
            criar([e])
            abrir(e.id)
          }}
        />
      )}
      {entrando && <DialogoEntrar onFechar={() => setEntrando(false)} />}
      <input ref={arquivo} type="file" accept=".json,application/json" className="hidden" aria-label="Arquivo da cópia" onChange={(e) => (void receberArquivo(e.target.files?.[0]), (e.target.value = ''))} />
      <Avisos />
    </div>
  )
}

function Item({ e, ativo, onAbrir, onDuplicar, onExcluir }: { e: Esquema; ativo: boolean; onAbrir: () => void; onDuplicar: () => void; onExcluir: () => void }) {
  const [confirma, setConfirma] = useState(false)
  const desde = useRef(0) // o segundo clique de um duplo clique (ou o Enter repetido) não confirma
  const cores = [...new Set(e.nos.map((n) => n.cor))].slice(0, 7)
  const b = 'grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-card hover:text-foreground'
  return (
    <li className="group relative">
      <button type="button" onClick={onAbrir} aria-current={ativo} className={`w-full rounded-lg px-3 py-2 text-left ${ativo ? 'bg-primary-tinta' : 'hover:bg-elevado'}`}>
        <span className="block truncate text-sm font-medium">{e.title || 'Sem nome'}</span>
        <span className="mt-1 flex h-6 items-center gap-1 whitespace-nowrap text-2xs [@media(hover:none)]:pr-14 text-muted-foreground">
          {cores.map((c, i) => (
            <span key={c} className={`size-2 rounded-full ${i > 3 ? '[@media(hover:none)]:hidden' : ''}`} style={{ background: corDe(c).hex, boxShadow: '0 0 0 1px rgba(148,163,184,.45)' }} />
          ))}
          <span className={ativo ? 'ml-0.5 text-texto-2' : 'ml-0.5'}>{quando(e.updatedAt)}</span>
        </span>
      </button>
      {confirma ? (
        <button type="button" autoFocus onClick={() => performance.now() - desde.current > 500 && onExcluir()} onKeyDown={(k) => k.key === 'Escape' && setConfirma(false)} onBlur={() => setConfirma(false)} className="absolute bottom-2 right-2 h-7 rounded-md bg-destructive px-2 text-2xs font-semibold text-white dark:text-[#1a0b0b]">
          Excluir?
        </button>
      ) : (
        <span className="absolute bottom-1.5 right-1.5 flex opacity-0 focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
          <button type="button" className={b} title="Duplicar" aria-label="Duplicar esquema" onClick={onDuplicar}>
            <CopyPlus className="size-3.5" />
          </button>
          <button type="button" className={b} title="Excluir" aria-label="Excluir esquema" onClick={() => ((desde.current = performance.now()), setConfirma(true))}>
            <Trash2 className="size-3.5" />
          </button>
        </span>
      )}
    </li>
  )
}
