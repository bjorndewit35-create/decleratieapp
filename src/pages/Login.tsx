import { useState } from 'react'
import { api } from '../api'
import { DEMO_USERS, setDemoUser } from '../api/demoApi'
import { useAuth } from '../auth'
import { Button, Card, ErrorBox, Field, Input } from '../components/ui'
import iconUrl from '../assets/icon.svg'

export function Login() {
  const { refresh } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [message, setMessage] = useState<string | null>(null)

  async function run(fn: () => Promise<void>, success?: string) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      await fn()
      if (success) setMessage(success)
      await refresh()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center">
          <img src={iconUrl} alt="" className="mx-auto h-14 w-14" />
          <h1 className="mt-3 text-2xl font-bold text-slate-900">Declaraties</h1>
          <p className="text-sm text-slate-500">Onkosten declareren en beoordelen</p>
        </div>

        {api.mode === 'demo' ? (
          <Card className="space-y-3 p-4">
            <p className="text-sm text-slate-600">
              Demo-modus: kies met welke rol je de app wilt bekijken. Je kunt later wisselen via je account.
            </p>
            {DEMO_USERS.map((u) => (
              <Button
                key={u.id}
                variant="secondary"
                className="w-full justify-between"
                onClick={() => run(async () => setDemoUser(u.id))}
              >
                <span>{u.label}</span>
                <span className="text-xs font-normal text-slate-500">{u.role}</span>
              </Button>
            ))}
          </Card>
        ) : (
          <Card className="p-4">
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault()
                run(() => api.signInWithPassword(email, password))
              }}
            >
              <Field label="E-mailadres">
                <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field label="Wachtwoord">
                <Input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
              <ErrorBox error={error} />
              {message && <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</div>}
              <Button type="submit" className="w-full" busy={busy} disabled={!email || !password}>
                Inloggen
              </Button>
              <div className="flex justify-between text-sm">
                <button
                  type="button"
                  className="text-brand-600"
                  disabled={!email || busy}
                  onClick={() => run(() => api.signInWithMagicLink(email), 'Check je e-mail voor de inloglink.')}
                >
                  Stuur inloglink
                </button>
                <button
                  type="button"
                  className="text-slate-500"
                  disabled={!email || busy}
                  onClick={() => run(() => api.resetPassword(email), 'Check je e-mail om een nieuw wachtwoord in te stellen.')}
                >
                  Wachtwoord vergeten
                </button>
              </div>
            </form>
          </Card>
        )}
        <p className="text-center text-xs text-slate-400">Nog geen account? Vraag de financial controller om een uitnodiging.</p>
      </div>
    </div>
  )
}
