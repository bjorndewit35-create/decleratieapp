import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import imageCompression from 'browser-image-compression'
import { api } from '../api'
import { useExpenseMutation } from '../hooks'
import type { Receipt } from '../lib/types'
import { Button, ErrorBox, Sheet } from './ui'
import { CameraIcon } from './icons'

export const useReceipts = (expenseId: string | undefined) =>
  useQuery({
    queryKey: ['receipts', expenseId],
    queryFn: () => api.listReceipts(expenseId!),
    enabled: !!expenseId,
  })

/** Verkleint foto's tot max. ~1600px / 0,8 MB voordat ze worden opgeslagen. */
export async function prepareReceipt(file: File): Promise<{ blob: Blob; type: string }> {
  if (file.type === 'application/pdf') return { blob: file, type: file.type }
  if (!file.type.startsWith('image/')) throw new Error('Kies een foto of PDF')
  try {
    const compressed = await imageCompression(file, {
      maxWidthOrHeight: 1600,
      maxSizeMB: 0.8,
      fileType: 'image/jpeg',
      initialQuality: 0.8,
      // Geen web worker: die laadt de bibliotheek anders van een externe CDN
      useWebWorker: false,
    })
    return { blob: compressed, type: 'image/jpeg' }
  } catch {
    // Bijv. HEIC op Android: origineel bewaren
    return { blob: file, type: file.type || 'image/jpeg' }
  }
}

function ReceiptThumb({ receipt, onOpen }: { receipt: Receipt; onOpen: (url: string) => void }) {
  const url = useQuery({ queryKey: ['receipt-url', receipt.id], queryFn: () => api.receiptUrl(receipt), staleTime: 5 * 60_000 })
  const isPdf = receipt.content_type === 'application/pdf'
  return (
    <button
      type="button"
      onClick={() => url.data && onOpen(url.data)}
      className="flex h-24 w-20 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
      aria-label="Bon bekijken"
    >
      {isPdf ? (
        <span className="text-xs font-semibold text-slate-600">PDF</span>
      ) : url.data ? (
        <img src={url.data} alt="Bon" className="h-full w-full object-cover" />
      ) : null}
    </button>
  )
}

export function ReceiptGallery({
  expenseId,
  canAdd,
  canDelete,
  onBeforeAdd,
}: {
  expenseId: string | undefined
  canAdd?: boolean
  canDelete?: boolean
  /** Wordt aangeroepen als de declaratie nog niet bestaat; geeft het nieuwe id terug. */
  onBeforeAdd?: () => Promise<string>
}) {
  const receipts = useReceipts(expenseId)
  const qc = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [viewing, setViewing] = useState<{ url: string; receipt: Receipt } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const remove = useExpenseMutation((r: Receipt) => api.deleteReceipt(r))

  async function onFiles(files: FileList | null) {
    if (!files?.length) return
    setBusy(true)
    setError(null)
    try {
      const id = expenseId ?? (await onBeforeAdd?.())
      if (!id) throw new Error('Sla de declaratie eerst op')
      for (const f of Array.from(files)) {
        const { blob, type } = await prepareReceipt(f)
        await api.uploadReceipt(id, blob, type)
      }
      await qc.invalidateQueries({ queryKey: ['receipts', id] })
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const list = receipts.data ?? []
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {list.map((r) => (
          <ReceiptThumb key={r.id} receipt={r} onOpen={(url) => setViewing({ url, receipt: r })} />
        ))}
        {canAdd && (
          <>
            <button
              type="button"
              onClick={() => input.current?.click()}
              disabled={busy}
              className="flex h-24 w-20 flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-brand-600/60 text-brand-600 hover:bg-brand-50"
            >
              {busy ? <span className="text-2xl leading-none">…</span> : <CameraIcon className="h-7 w-7" />}
              <span className="text-xs font-medium">{busy ? 'Bezig' : 'Bon toevoegen'}</span>
            </button>
            <input
              ref={input}
              type="file"
              accept="image/*,application/pdf"
              capture="environment"
              multiple
              hidden
              onChange={(e) => onFiles(e.target.files)}
            />
          </>
        )}
        {!canAdd && list.length === 0 && <span className="text-sm text-slate-500">Geen bon</span>}
      </div>
      {canAdd && (
        <button
          type="button"
          className="text-xs text-brand-600 underline"
          onClick={() => {
            if (!input.current) return
            input.current.removeAttribute('capture')
            input.current.click()
            input.current.setAttribute('capture', 'environment')
          }}
        >
          Of kies een bestaande foto / PDF
        </button>
      )}
      <ErrorBox error={error ?? remove.error} />
      <Sheet open={!!viewing} onClose={() => setViewing(null)} title="Bon">
        {viewing && (
          <div className="space-y-3">
            {viewing.receipt.content_type === 'application/pdf' ? (
              <a href={viewing.url} target="_blank" rel="noreferrer" className="text-brand-600 underline">
                PDF openen
              </a>
            ) : (
              <img src={viewing.url} alt="Bon" className="mx-auto max-h-[70vh] rounded-lg" />
            )}
            {canDelete && (
              <Button
                variant="secondary"
                className="w-full"
                busy={remove.isPending}
                onClick={async () => {
                  await remove.mutateAsync([viewing.receipt])
                  setViewing(null)
                }}
              >
                Bon verwijderen
              </Button>
            )}
          </div>
        )}
      </Sheet>
    </div>
  )
}
