import { useState } from 'react'
import { api } from '../api'
import { useExpenseMutation } from '../hooks'
import { Button, ErrorBox, Field, Sheet, Textarea } from './ui'

/** Goed- of afkeuren door de financial controller (één of meerdere declaraties). */
export function FcActions({ ids, onDone, compact }: { ids: string[]; onDone?: () => void; compact?: boolean }) {
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const review = useExpenseMutation((approve: boolean, r?: string) => api.fcReview(ids, approve, r))
  const label = ids.length > 1 ? ` (${ids.length})` : ''

  return (
    <>
      <div className={compact ? 'flex gap-2' : 'grid grid-cols-2 gap-2'}>
        <Button variant="secondary" disabled={!ids.length || review.isPending} onClick={() => setRejecting(true)}>
          Afkeuren{label}
        </Button>
        <Button
          variant="success"
          busy={review.isPending}
          disabled={!ids.length}
          onClick={async () => {
            await review.mutateAsync([true])
            onDone?.()
          }}
        >
          Goedkeuren{label}
        </Button>
      </div>
      <ErrorBox error={review.error} />
      <Sheet open={rejecting} onClose={() => setRejecting(false)} title="Declaratie afkeuren">
        <div className="space-y-3">
          <Field label="Reden (zichtbaar voor de medewerker)">
            <Textarea rows={3} value={reason} autoFocus onChange={(e) => setReason(e.target.value)} />
          </Field>
          <ErrorBox error={review.error} />
          <Button
            variant="danger"
            className="w-full"
            busy={review.isPending}
            disabled={!reason.trim()}
            onClick={async () => {
              await review.mutateAsync([false, reason])
              setRejecting(false)
              setReason('')
              onDone?.()
            }}
          >
            Afkeuren
          </Button>
        </div>
      </Sheet>
    </>
  )
}

/** Beoordeling door de accountmanager: akkoord + doorbelasten ja/nee, of afkeuren. */
export function AmActions({ ids, onDone }: { ids: string[]; onDone?: () => void }) {
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const review = useExpenseMutation((approve: boolean, recharge: boolean, r?: string) => api.amReview(ids, approve, recharge, r))
  const label = ids.length > 1 ? ` (${ids.length})` : ''
  const run = async (approve: boolean, recharge: boolean, r?: string) => {
    await review.mutateAsync([approve, recharge, r])
    onDone?.()
  }

  return (
    <>
      <div className="grid gap-2 sm:grid-cols-3">
        <Button variant="success" busy={review.isPending} disabled={!ids.length} onClick={() => run(true, true)}>
          Akkoord · doorbelasten{label}
        </Button>
        <Button variant="secondary" disabled={!ids.length || review.isPending} onClick={() => run(true, false)}>
          Akkoord · niet doorbelasten
        </Button>
        <Button variant="ghost" className="text-red-600" disabled={!ids.length || review.isPending} onClick={() => setRejecting(true)}>
          Afkeuren
        </Button>
      </div>
      <ErrorBox error={review.error} />
      <Sheet open={rejecting} onClose={() => setRejecting(false)} title="Projectkosten afkeuren">
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            De kosten zijn al goedgekeurd voor uitbetaling door de financial controller. Afkeuren betekent dat ze niet aan de klant
            worden doorbelast.
          </p>
          <Field label="Reden">
            <Textarea rows={3} value={reason} autoFocus onChange={(e) => setReason(e.target.value)} />
          </Field>
          <Button
            variant="danger"
            className="w-full"
            busy={review.isPending}
            disabled={!reason.trim()}
            onClick={async () => {
              await run(false, false, reason)
              setRejecting(false)
              setReason('')
            }}
          >
            Afkeuren
          </Button>
        </div>
      </Sheet>
    </>
  )
}
