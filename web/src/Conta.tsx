// Tudo o que é da conta: entrar com o Google, o menu, sair, excluir, levar o que foi feito sem login.
import { CloudUpload, Download, FolderOpen, LogOut, MoreHorizontal, SunMoon, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiErro, api } from './nucleo/api'
import { baixarCopia, entrar, excluirConta, lerConfig, levarParaConta, sair, useArmazem } from './nucleo/armazem'
import { avisar } from './nucleo/aviso'
import { plural } from './nucleo/util'
import { Modal } from './ui/Modal'

const texto = (e: unknown) => (e instanceof Error ? e.message : String(e))
const PRIM = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-forte disabled:opacity-40'
const SEC = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium hover:bg-elevado disabled:opacity-40'
const PERIGO = 'inline-flex h-9 items-center justify-center rounded-lg bg-destructive px-4 text-xs font-semibold text-white disabled:opacity-40 dark:text-[#1a0b0b]'
const Erro = ({ children }: { children: ReactNode }) => (children ? <p role="alert" className="mt-3 rounded-md bg-perigo-tinta px-2.5 py-1.5 text-xs text-destructive">{children}</p> : null)

// ---- o botão do Google: o script dele só é carregado quando a janela de login abre
interface Gsi {
  initialize(o: Record<string, unknown>): void
  renderButton(el: HTMLElement, o: Record<string, unknown>): void
}
const gsi = () => (window as unknown as { google?: { accounts?: { id?: Gsi } } }).google?.accounts?.id
let carregando: Promise<Gsi> | undefined
function carregarGoogle(): Promise<Gsi> {
  carregando ??= new Promise<Gsi>((ok, falha) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => (gsi() ? ok(gsi()!) : falha(new Error()))
    s.onerror = () => (s.remove(), falha(new Error()))
    document.head.append(s)
  }).catch(() => {
    carregando = undefined
    throw new Error('Não consegui carregar o login do Google. Confira a internet ou o bloqueador de anúncios.')
  })
  return carregando
}

export function DialogoEntrar({ onFechar }: { onFechar: () => void }) {
  const { google, ensaio, nuvem, conta } = useArmazem()
  const [erro, setErro] = useState('')
  const [fase, setFase] = useState<'abrindo' | 'pronto' | 'entrando'>('abrindo')
  const [email, setEmail] = useState('ana@exemplo.com')
  const lugar = useRef<HTMLDivElement>(null)
  const fechar = useRef(onFechar)
  fechar.current = onFechar

  const tentar = async (rota: 'login/google' | 'login/ensaio', corpo: unknown) => {
    setErro('')
    setFase('entrando')
    try {
      await entrar(rota, corpo)
      avisar('Você entrou na sua conta')
      fechar.current()
    } catch (e) {
      setErro(texto(e))
      setFase('pronto')
    }
  }
  const tentarRef = useRef(tentar)
  tentarRef.current = tentar

  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        const c = await lerConfig()
        if (c.google) {
          const [{ nonce }, g] = await Promise.all([api<{ nonce: string }>('login/nonce', {}), carregarGoogle()])
          if (!vivo || !lugar.current) return
          g.initialize({ client_id: c.google, nonce, ux_mode: 'popup', auto_select: false, callback: (r: { credential?: string }) => r.credential && void tentarRef.current('login/google', { credential: r.credential }) })
          g.renderButton(lugar.current, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', locale: 'pt-BR', width: Math.min(300, lugar.current.clientWidth) })
        }
        if (vivo) setFase('pronto')
      } catch (e) {
        if (!vivo) return
        setErro(e instanceof ApiErro && e.status === 0 ? 'Sem internet. Dá para continuar criando e entrar depois.' : texto(e))
        setFase('pronto')
      }
    })()
    return () => {
      vivo = false
    }
  }, [])

  return (
    <Modal titulo={nuvem === 'expirada' ? 'Entre de novo' : 'Entrar'} onFechar={onFechar} largura="max-w-sm">
      <p className="mt-1.5 text-sm text-texto-2">{nuvem === 'expirada' ? `Seu acesso venceu. O que você fez está guardado aqui e vai para a conta quando você entrar com ${conta?.email ?? 'o mesmo e-mail'}.` : 'Com a conta, seus esquemas abrem em qualquer computador. Sem ela, continuam só neste navegador.'}</p>
      <div ref={lugar} className={`mt-4 flex justify-center ${google ? 'min-h-11' : ''} ${fase === 'entrando' ? 'pointer-events-none opacity-50' : ''}`} />
      {fase !== 'pronto' && <p className="mt-2 text-center text-xs text-muted-foreground">{fase === 'entrando' ? 'Entrando…' : 'Abrindo o login…'}</p>}
      {fase === 'pronto' && !google && !ensaio && !erro && <Erro>O login com o Google ainda não está ligado neste site. Seus esquemas continuam salvos neste navegador.</Erro>}
      {ensaio && (
        <form className="mt-3 rounded-lg border border-dashed border-borda-forte p-3" onSubmit={(e) => (e.preventDefault(), void tentar('login/ensaio', { email }))}>
          <p className="text-xs font-semibold">Login de teste (só no ensaio local)</p>
          <div className="mt-2 flex gap-2">
            <input value={email} onChange={(e) => setEmail(e.target.value)} aria-label="E-mail de teste" className="h-9 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-xs outline-none focus:border-primary" />
            <button type="submit" disabled={fase === 'entrando'} className={PRIM}>Entrar</button>
          </div>
        </form>
      )}
      <Erro>{erro}</Erro>
      <p className="mt-4 text-xs text-muted-foreground">
        Do Google recebemos só nome, e-mail e foto. Ao entrar, você aceita os <a href="/termos" target="_blank" className="underline">termos</a> e a <a href="/privacidade" target="_blank" className="underline">política de privacidade</a>.
      </p>
    </Modal>
  )
}

function Levar({ n, onFechar, onDeixar }: { n: number; onFechar: () => void; onDeixar: () => void }) {
  const [indo, setIndo] = useState(false)
  return (
    <Modal titulo="Levar para a sua conta?" onFechar={onDeixar}>
      <p className="mt-1.5 text-sm text-texto-2">Você tem {plural(n, 'esquema feito', 'esquemas feitos')} neste navegador antes de entrar. Na conta, {n === 1 ? 'ele abre' : 'eles abrem'} em qualquer computador.</p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onDeixar} className={SEC}>Deixar só neste navegador</button>
        <button
          type="button"
          disabled={indo}
          className={PRIM}
          onClick={async () => {
            setIndo(true)
            const q = await levarParaConta()
            avisar(`${plural(q, 'esquema levado', 'esquemas levados')} para a conta`, 'ok', 3000)
            onFechar()
          }}
        >
          <CloudUpload className="size-3.5" /> Levar para a conta
        </button>
      </div>
    </Modal>
  )
}

function Sair({ faltam, onFechar }: { faltam: number; onFechar: () => void }) {
  const [erro, setErro] = useState('')
  return (
    <Modal titulo="Sair sem salvar na conta?" onFechar={onFechar}>
      <p className="mt-1.5 text-sm text-texto-2">
        {plural(faltam, 'esquema ainda não foi', 'esquemas ainda não foram')} para a conta. Sair apaga a cópia deste navegador, e {faltam === 1 ? 'essa mudança se perde' : 'essas mudanças se perdem'}. Baixe uma cópia antes, se precisar.
      </p>
      <Erro>{erro}</Erro>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={baixarCopia} className={`${SEC} mr-auto`}><Download className="size-3.5" /> Baixar cópia</button>
        <button type="button" onClick={() => void sair(true).then(onFechar, (e) => setErro(texto(e)))} className={PERIGO}>Sair mesmo assim</button>
        <button type="button" onClick={onFechar} className={PRIM}>Continuar na conta</button>
      </div>
    </Modal>
  )
}

function Excluir({ onFechar }: { onFechar: () => void }) {
  const { itens, conta } = useArmazem()
  const [certo, setCerto] = useState(false)
  const [indo, setIndo] = useState(false)
  const [erro, setErro] = useState('')
  return (
    <Modal titulo="Excluir a conta" onFechar={onFechar}>
      <p className="mt-1.5 text-sm text-texto-2">
        Apaga do servidor a conta {conta?.email} e {itens.length === 1 ? 'o esquema dela' : `os ${itens.length} esquemas dela`}. Não dá para desfazer.
      </p>
      <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={certo} onChange={(e) => setCerto(e.target.checked)} /> Entendi que perco tudo da conta</label>
      <Erro>{erro}</Erro>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={baixarCopia} className={`${SEC} mr-auto`}><Download className="size-3.5" /> Baixar cópia</button>
        <button type="button" onClick={onFechar} className={SEC}>Cancelar</button>
        <button
          type="button"
          disabled={!certo || indo}
          className={PERIGO}
          onClick={async () => {
            setIndo(true)
            try {
              await excluirConta()
              avisar('Conta excluída', 'ok', 3000)
              onFechar()
            } catch (e) {
              setErro(texto(e))
              setIndo(false)
            }
          }}
        >
          Excluir conta
        </button>
      </div>
    </Modal>
  )
}

export function MenuConta({ onEntrar, onAbrirCopia, escuro, onTema }: { onEntrar: () => void; onAbrirCopia: () => void; escuro: boolean; onTema: () => void }) {
  const { conta, anonimos, nuvem, itens, contas } = useArmazem()
  const [aberto, setAberto] = useState(false)
  const [janela, setJanela] = useState<'levar' | 'excluir' | { sair: number } | null>(null)
  const [semFoto, setSemFoto] = useState(false)
  const caixa = useRef<HTMLDivElement>(null)

  // Entrou agora e há esquemas de antes: pergunta uma vez por entrada.
  const perguntado = useRef<string | null>(null)
  useEffect(() => {
    if (!conta) perguntado.current = null
    else if (anonimos && perguntado.current !== conta.id) {
      perguntado.current = conta.id
      if (sessionStorage.getItem('esq.levar') !== conta.id) setJanela('levar')
      sessionStorage.setItem('esq.levar', conta.id)
    }
  }, [conta, anonimos])
  useEffect(() => {
    if (!aberto) return
    const fora = (e: Event) => !caixa.current?.contains(e.target as Node) && setAberto(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false)
    window.addEventListener('pointerdown', fora, true)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', fora, true)
      window.removeEventListener('keydown', esc)
    }
  }, [aberto])

  // Estável entre atualizações: recriar o componente tiraria o foco de quem anda pelo menu no teclado.
  const Linha = useMemo(() => ({ I, on, perigo, off, children }: { I: typeof LogOut; on: () => void; perigo?: boolean; off?: boolean; children: ReactNode }) => (
    <button type="button" disabled={off} onClick={() => (setAberto(false), on())} className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm hover:bg-elevado disabled:opacity-40 ${perigo ? 'text-destructive' : ''}`}>
      <I className="size-4 shrink-0" /> {children}
    </button>
  ), [])
  return (
    <div ref={caixa} className="relative flex shrink-0 items-center gap-1.5">
      {contas && (!conta || nuvem === 'expirada') && (
        <button type="button" onClick={onEntrar} className="h-8 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-elevado">
          Entrar
        </button>
      )}
      <button type="button" data-conta onClick={() => setAberto(!aberto)} aria-expanded={aberto} aria-label={conta ? `Conta de ${conta.nome || conta.email}` : 'Mais opções'} className="grid size-8 place-items-center overflow-hidden rounded-full text-texto-2 hover:bg-elevado">
        {!conta ? (
          <MoreHorizontal className="size-4" />
        ) : conta.foto && !semFoto ? (
          <img src={conta.foto} alt="" referrerPolicy="no-referrer" onError={() => setSemFoto(true)} className="size-7 rounded-full" />
        ) : (
          <span className="grid size-7 place-items-center rounded-full bg-primary-tinta text-xs font-bold text-primary">{(conta.nome || conta.email).slice(0, 1).toUpperCase()}</span>
        )}
      </button>
      {aberto && (
        <div className="surge absolute right-0 top-full z-30 mt-1.5 w-64 rounded-xl border border-border bg-card p-1.5 shadow-flutua">
          {conta && (
            <div className="mb-1 border-b border-border px-2.5 pb-2 pt-1">
              <p className="truncate text-sm font-semibold">{conta.nome || conta.email}</p>
              <p className="truncate text-xs text-muted-foreground">{conta.email}</p>
            </div>
          )}
          {conta && anonimos > 0 && <Linha I={CloudUpload} on={() => setJanela('levar')}>Trazer {plural(anonimos, 'esquema', 'esquemas')} deste navegador</Linha>}
          <div className="sm:hidden"><Linha I={SunMoon} on={onTema}>{escuro ? 'Usar tema claro' : 'Usar tema escuro'}</Linha></div>
          <Linha I={Download} off={!itens.length} on={baixarCopia}>Baixar cópia de tudo</Linha>
          <Linha I={FolderOpen} on={onAbrirCopia}>Abrir uma cópia</Linha>
          {conta && (
            <>
              <Linha
                I={LogOut}
                on={() =>
                  void sair().then(
                    (n) => (n ? setJanela({ sair: n }) : avisar('Você saiu. Seus esquemas continuam guardados na conta.', 'ok', 4000)),
                    (e) => avisar(texto(e), 'erro'),
                  )
                }
              >
                Sair
              </Linha>
              <Linha I={Trash2} perigo on={() => setJanela('excluir')}>Excluir a conta…</Linha>
            </>
          )}
          <p className="mt-1 flex gap-3 border-t border-border px-2.5 pb-1 pt-2 text-xs text-muted-foreground">
            <a href="/privacidade" className="hover:underline">Privacidade</a>
            <a href="/termos" className="hover:underline">Termos de uso</a>
          </p>
        </div>
      )}
      {janela === 'levar' && anonimos > 0 && <Levar n={anonimos} onFechar={() => setJanela(null)} onDeixar={() => (setJanela(null), avisar('Continuam neste navegador. Para levar depois, use “Trazer” na lista.', 'ok', 6000))} />}
      {janela === 'excluir' && <Excluir onFechar={() => setJanela(null)} />}
      {janela && typeof janela === 'object' && <Sair faltam={janela.sair} onFechar={() => setJanela(null)} />}
    </div>
  )
}
