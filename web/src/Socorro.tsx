// Se a tela quebrar, ninguém fica trancado do lado de fora: solta o último esquema aberto (o provável culpado) e
// oferece a cópia de tudo.
import { Component, type ReactNode } from 'react'
import { ABERTO } from './App'
import { baixarCopia } from './nucleo/armazem'
import { gravarPref } from './nucleo/prefs'

export class Socorro extends Component<{ children: ReactNode }, { quebrou: boolean }> {
  state = { quebrou: false }
  static getDerivedStateFromError() {
    return { quebrou: true }
  }
  componentDidCatch() {
    gravarPref('esquemas.ativo', null)
    try {
      sessionStorage.setItem(ABERTO, '')
    } catch {
      /* sem armazenamento */
    }
  }
  render() {
    if (!this.state.quebrou) return this.props.children
    return (
      <main role="alert" className="grid h-full place-items-center p-6">
        <div className="max-w-md">
          <h1 className="text-xl font-semibold">Este esquema não abriu</h1>
          <p className="mt-2 text-sm text-texto-2">Seus esquemas continuam guardados. Volte ao início para abrir outro, ou baixe uma cópia de tudo antes.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" autoFocus onClick={() => location.reload()} className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-forte">Voltar ao início</button>
            <button type="button" onClick={baixarCopia} className="h-9 rounded-lg border border-border px-3 text-xs font-medium hover:bg-elevado">Baixar cópia de tudo</button>
          </div>
        </div>
      </main>
    )
  }
}
