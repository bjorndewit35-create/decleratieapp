import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { DEMO_USERS, setDemoUser } from '../api/demoApi'
import { useAuth, useMe } from '../auth'
import { Button, Card, ErrorBox, Field, Input, PageTitle } from '../components/ui'

export function Account() {
  const me = useMe()
  const { refresh } = useAuth()
  const navigate = useNavigate()
  return (
    <div className="mx-auto max-w-md space-y-4">
      <PageTitle>Account</PageTitle>
      <Card className="p-4">
        <div className="font-semibold">{me.full_name}</div>
        <div className="text-sm text-slate-500">{me.email}</div>
        {me.employee_number && <div className="text-sm text-slate-500">Personeelsnummer {me.employee_number}</div>}
      </Card>

      {api.mode === 'demo' ? (
        <Card className="space-y-2 p-4">
          <div className="text-sm font-medium">Wissel van demo-gebruiker</div>
          {DEMO_USERS.map((u) => (
            <Button
              key={u.id}
              variant={u.id === me.id ? 'primary' : 'secondary'}
              className="w-full justify-between"
              onClick={async () => {
                setDemoUser(u.id)
                await refresh()
                navigate('/')
              }}
            >
              <span>{u.label}</span>
              <span className="text-xs font-normal opacity-80">{u.role}</span>
            </Button>
          ))}
        </Card>
      ) : (
        <PasswordForm />
      )}

      <Button variant="secondary" className="w-full" onClick={() => api.signOut()}>
        Uitloggen
      </Button>
    </div>
  )
}

export function PasswordForm({ onDone }: { onDone?: () => void }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [done, setDone] = useState(false)
  return (
    <Card className="p-4">
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setError(null)
          try {
            await api.updatePassword(password)
            setDone(true)
            setPassword('')
            onDone?.()
          } catch (err) {
            setError(err)
          } finally {
            setBusy(false)
          }
        }}
      >
        <Field label="Nieuw wachtwoord" hint="Minimaal 8 tekens">
          <Input type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <ErrorBox error={error} />
        {done && <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Wachtwoord opgeslagen.</div>}
        <Button type="submit" className="w-full" busy={busy} disabled={password.length < 8}>
          Wachtwoord instellen
        </Button>
      </form>
    </Card>
  )
}

export function SetPassword() {
  const navigate = useNavigate()
  return (
    <div className="mx-auto max-w-md space-y-4">
      <PageTitle>Welkom! Stel je wachtwoord in</PageTitle>
      <p className="text-sm text-slate-600">Hiermee log je voortaan in. Je kunt ook altijd een inloglink per e-mail aanvragen.</p>
      <PasswordForm onDone={() => setTimeout(() => navigate('/'), 800)} />
    </div>
  )
}
