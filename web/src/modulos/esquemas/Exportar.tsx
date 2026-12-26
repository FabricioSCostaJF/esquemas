// Exportar a lousa em PNG: baixar ou copiar. A imagem é feita aqui no navegador; nada vai para o servidor.
import { Copy, Download, Loader2 } from 'lucide-react'
import { useEffect, useState, type RefObject } from 'react'
import { avisar } from '../../nucleo/aviso'
import { usePref } from '../../nucleo/prefs'
import { Modal } from '../../ui/Modal'
import { cenaParaPng } from './png'
import { nomeArquivo } from './tipos'

const erroTexto = (e: unknown) => (e instanceof Error ? e.message : String(e))

export function DialogoExportar({ titulo, cena, selecao, onFechar }: { titulo: string; cena: RefObject<HTMLDivElement | null>; selecao: Set<string>; onFechar: () => void }) {
  const [nome, setNome] = useState(() => nomeArquivo(titulo))
  const [nitidez, setNitidez] = usePref<number>('esquemas.nitidez', 2)
  const [transparente, setTransparente] = useState(false)
  const [soSel, setSoSel] = useState(false)
  const [foto, setFoto] = useState<{ blob: Blob; url: string; w: number; h: number } | null>(null)
  const [erro, setErro] = useState('')

  useEffect(() => {
    let vivo = true
    let url = ''
    setFoto(null)
    setErro('')
    if (!cena.current) return
    cenaParaPng(cena.current, { nitidez, transparente, ids: soSel ? selecao : undefined })
      .then(async (blob) => {
        const bm = await createImageBitmap(blob)
        const { width: w, height: h } = bm
        bm.close()
        if (!vivo) return
        url = URL.createObjectURL(blob)
        setFoto({ blob, url, w, h })
      })
      .catch((e) => vivo && setErro(`Não consegui gerar a imagem: ${erroTexto(e)}`))
    return () => {
      vivo = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [cena, nitidez, transparente, soSel, selecao])

  const baixar = () => {
    if (!foto) return
    const a = document.createElement('a')
    // Endereço próprio: o da prévia é solto quando a janela fecha.
    a.href = URL.createObjectURL(foto.blob)
    a.download = `${nomeArquivo(nome)}.png`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
    avisar('PNG baixado')
    onFechar()
  }
  const copiar = async () => {
    if (!foto) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': foto.blob })])
      avisar('Imagem copiada')
      onFechar()
    } catch {
      setErro('Este navegador não deixou copiar a imagem. Use Baixar PNG.')
    }
  }

  return (
    <Modal titulo="Exportar PNG" onFechar={onFechar} largura="max-w-3xl">
      <form className="mt-3 flex flex-col gap-3" onSubmit={(e) => (e.preventDefault(), baixar())}>
        <div className="grid h-[42vh] place-items-center overflow-hidden rounded-lg border border-border p-2" style={{ background: 'repeating-conic-gradient(#d9dee6 0 25%, #f4f6f9 0 50%) 0 0/18px 18px' }}>
          {foto ? <img src={foto.url} alt="Prévia da imagem" className="max-h-[calc(42vh-1rem)] max-w-full object-contain" /> : !erro && <Loader2 className="size-5 animate-spin text-slate-500 motion-reduce:animate-none" />}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <label className="flex min-w-52 flex-1 items-center rounded-md border border-border bg-background focus-within:border-primary">
            <input value={nome} onChange={(e) => setNome(e.target.value)} aria-label="Nome do arquivo" className="min-w-0 flex-1 bg-transparent px-2.5 py-2 outline-none" />
            <span className="pr-2.5 text-muted-foreground">.png</span>
          </label>
          <label className="flex items-center gap-1.5">
            Nitidez
            <select value={nitidez} onChange={(e) => setNitidez(Number(e.target.value))} className="h-8 rounded-md border border-border bg-background px-1.5">
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={transparente} onChange={(e) => setTransparente(e.target.checked)} /> Fundo transparente
          </label>
          {selecao.size > 0 && (
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={soSel} onChange={(e) => setSoSel(e.target.checked)} /> Só o selecionado
            </label>
          )}
        </div>
        {erro && (
          <p role="alert" className="rounded-md bg-perigo-tinta px-2.5 py-1.5 text-xs text-destructive">
            {erro}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-auto text-2xs tabular-nums text-muted-foreground">{foto && `${foto.w} × ${foto.h} px · ${Math.ceil(foto.blob.size / 1024)} KB`}</span>
          <button type="button" onClick={() => void copiar()} disabled={!foto} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium hover:bg-elevado disabled:opacity-40">
            <Copy className="size-3.5" /> Copiar imagem
          </button>
          <button type="submit" disabled={!foto} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-forte disabled:opacity-40">
            <Download className="size-3.5" /> Baixar PNG
          </button>
        </div>
      </form>
    </Modal>
  )
}
