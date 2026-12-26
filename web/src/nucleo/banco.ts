// O que fica guardado neste navegador: IndexedDB, um registro por esquema. `dono` separa os espaços: 'anon' (sem
// login) e 'u<id>' (cópia local da conta). Sem IndexedDB (navegação privada de alguns navegadores), vive só na memória.
import type { Esquema } from '../modulos/esquemas/tipos'

export interface Reg {
  chave: string
  dono: string
  id: string
  dados: Esquema
  /** Versão do servidor de que esta partiu; 0 = a conta ainda não tem. */
  rev: number
  /** Muda a cada edição: diz se o que foi enviado ainda é o que está aqui. */
  v: string
  sujo: boolean
  excluido: boolean
}

let abrindo: Promise<IDBDatabase | null> | undefined
const memoria = new Map<string, Reg>()

function abrir() {
  abrindo ??= new Promise((ok) => {
    try {
      const p = indexedDB.open('esquemas', 1)
      p.onupgradeneeded = () => p.result.createObjectStore('itens', { keyPath: 'chave' }).createIndex('dono', 'dono')
      p.onsuccess = () => {
        p.result.onversionchange = () => p.result.close()
        ok(p.result)
      }
      p.onerror = () => ok(null)
      p.onblocked = () => ok(null)
    } catch {
      ok(null)
    }
  })
  return abrindo
}
export const temBanco = async () => !!(await abrir())

/** Uma transação: ou tudo entra, ou nada. */
async function transacao(fn: (s: IDBObjectStore) => void): Promise<void> {
  const db = await abrir()
  if (!db) return
  await new Promise<void>((ok, falha) => {
    const t = db.transaction('itens', 'readwrite')
    t.oncomplete = () => ok()
    t.onabort = t.onerror = () => falha(t.error ?? new Error('gravação interrompida'))
    fn(t.objectStore('itens'))
  })
}

export async function lerDono(dono: string): Promise<Reg[]> {
  const db = await abrir()
  if (!db) return [...memoria.values()].filter((r) => r.dono === dono)
  return new Promise((ok, falha) => {
    const p = db.transaction('itens').objectStore('itens').index('dono').getAll(dono)
    p.onsuccess = () => ok(p.result as Reg[])
    p.onerror = () => falha(p.error)
  })
}

/** Grava e tira no mesmo passo. */
export async function gravar(por: Reg[], tirar: string[] = []) {
  if (!(await temBanco())) {
    por.forEach((r) => memoria.set(r.chave, r))
    return tirar.forEach((c) => memoria.delete(c))
  }
  await transacao((s) => {
    por.forEach((r) => s.put(r))
    tirar.forEach((c) => s.delete(c))
  })
}

/** Tira as cópias já enviadas de contas que não são a de agora. O que falta enviar fica. */
export const tirarSobras = (manter: string[]) =>
  transacao((s) => {
    const p = s.openCursor()
    p.onsuccess = () => {
      const c = p.result
      if (!c) return
      const r = c.value as Reg
      if (!r.sujo && !manter.includes(r.dono)) c.delete()
      c.continue()
    }
  })

/** Lê e grava na mesma transação: outra aba pode ter escrito no meio. `null` tira; registro que sumiu não volta. */
export async function atualizar(chave: string, fn: (r: Reg) => Reg | null) {
  if (!(await temBanco())) {
    const r = memoria.get(chave)
    const n = r && fn(r)
    if (n) memoria.set(chave, n)
    else memoria.delete(chave)
    return
  }
  await transacao((s) => {
    const p = s.get(chave)
    p.onsuccess = () => {
      if (!p.result) return
      const n = fn(p.result as Reg)
      if (n) s.put(n)
      else s.delete(chave)
    }
  })
}
