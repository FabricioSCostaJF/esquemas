// A API do servidor (server/api/index.php). `status` 0 = não houve resposta (sem internet, servidor fora).
export interface Conta {
  id: string
  email: string
  nome: string
  foto: string
}
export class ApiErro extends Error {
  constructor(
    public status: number,
    msg: string,
    public corpo: Record<string, unknown> = {},
  ) {
    super(msg)
  }
}

/** `conta`: de quem são os dados. Se a sessão do navegador já é de outra, o servidor recusa. */
export async function api<T>(rota: string, corpo?: unknown, conta?: string): Promise<T> {
  let r: Response
  try {
    r = await fetch(`/api/index.php?r=${rota}`, {
      signal: AbortSignal.timeout(25_000),
      headers: { ...(conta && { 'X-Esquemas-Conta': conta }), ...(corpo !== undefined && { 'Content-Type': 'application/json', 'X-Esquemas': '1' }) },
      ...(corpo !== undefined && { method: 'POST', body: JSON.stringify(corpo) }),
    })
  } catch {
    throw new ApiErro(0, 'Sem conexão com o servidor.')
  }
  const d = (await r.json().catch(() => null)) as Record<string, unknown> | null
  // 200 sem JSON = portal de Wi-Fi ou proxy no meio: conta como sem conexão.
  if (!d) throw new ApiErro(r.ok ? 0 : r.status, 'O servidor não respondeu direito.')
  if (!r.ok) throw new ApiErro(r.status, typeof d.erro === 'string' ? d.erro : 'O servidor recusou o pedido.', d)
  return d as T
}
