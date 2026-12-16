import { useState } from 'react'
import { Navigate, useLocation } from 'react-router'
import { toast } from 'sonner'
import { MailCheck, Wifi } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { Tabs } from '@/components/ui/misc'
import { useAuth } from '@/features/auth/AuthProvider'
import { authErrorCode, authErrorMessage } from '@/features/auth/authErrors'

type Mode = 'login' | 'register' | 'magic' | 'forgot'
type Notice = { tone: 'info' | 'error'; text: string; canResend?: boolean }

export default function LoginPage() {
  const { session } = useAuth()
  const location = useLocation()
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [orgName, setOrgName] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)

  if (session) {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && from.startsWith('/') && !from.startsWith('//') ? from : '/'} replace />
  }

  const redirectTo = window.location.origin + import.meta.env.BASE_URL

  function switchMode(m: Mode) {
    setMode(m)
    setNotice(null)
  }

  async function resendConfirmation() {
    if (!email) return toast.error('Isi email terlebih dahulu')
    setLoading(true)
    const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectTo } })
    setLoading(false)
    if (error) return setNotice({ tone: 'error', text: authErrorMessage(error), canResend: true })
    setNotice({ tone: 'info', text: `Email konfirmasi dikirim ulang ke ${email}. Periksa juga folder Spam/Promosi. Pengirim: noreply@mail.app.supabase.io` })
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setNotice(null)
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else if (mode === 'register') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: redirectTo,
            data: { full_name: fullName, organization_name: orgName, join_code: joinCode },
          },
        })
        if (error) throw error
        if (!data.session) {
          setMode('login')
          setNotice({
            tone: 'info',
            text: `Akun dibuat. Buka email ${email} dan klik tautan konfirmasi, lalu masuk. Periksa juga folder Spam.`,
            canResend: true,
          })
        }
      } else if (mode === 'magic') {
        const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo, shouldCreateUser: false } })
        if (error) throw error
        setNotice({ tone: 'info', text: `Magic link terkirim ke ${email}. Klik tautannya untuk langsung masuk (sekaligus mengonfirmasi email).` })
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
        if (error) throw error
        setNotice({ tone: 'info', text: `Tautan reset password dikirim ke ${email}. Klik tautannya, lalu buat password baru.` })
      }
    } catch (err) {
      const code = authErrorCode(err)
      setNotice({ tone: 'error', text: authErrorMessage(err), canResend: code === 'email_not_confirmed' })
    } finally {
      setLoading(false)
    }
  }

  const submitLabel = { login: 'Masuk', register: 'Daftar', magic: 'Kirim magic link', forgot: 'Kirim tautan reset' }[mode]

  return (
    <div className="flex min-h-full items-center justify-center bg-gradient-to-br from-teal-50 to-slate-100 p-4 dark:from-slate-950 dark:to-slate-900">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 shadow-lg">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Wifi className="size-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold">NetPlant</h1>
            <p className="text-xs text-muted-foreground">Layout jaringan & inventaris access point</p>
          </div>
        </div>
        {mode === 'forgot' ? (
          <p className="text-sm font-medium">Lupa password</p>
        ) : (
          <Tabs<Mode>
            value={mode}
            onChange={switchMode}
            items={[
              { value: 'login', label: 'Masuk' },
              { value: 'register', label: 'Daftar' },
              { value: 'magic', label: 'Magic link' },
            ]}
          />
        )}

        {notice && (
          <div
            role="status"
            className={
              notice.tone === 'error'
                ? 'mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
                : 'mt-4 flex gap-2 rounded-lg border border-teal-200 bg-teal-50 p-3 text-sm text-teal-900 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200'
            }
          >
            {notice.tone === 'info' && <MailCheck className="mt-0.5 size-4 shrink-0" />}
            <div>
              <p>{notice.text}</p>
              {notice.canResend && (
                <button type="button" onClick={resendConfirmation} disabled={loading} className="mt-2 font-medium underline underline-offset-2">
                  Kirim ulang email konfirmasi
                </button>
              )}
            </div>
          </div>
        )}

        <form onSubmit={submit} className="mt-5 flex flex-col gap-3">
          {mode === 'register' && (
            <Field label="Nama lengkap">
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </Field>
          )}
          <Field label="Email">
            <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value.trim())} required />
          </Field>
          {(mode === 'login' || mode === 'register') && (
            <Field label={mode === 'register' ? 'Password (min. 6 karakter)' : 'Password'}>
              <Input
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </Field>
          )}
          {mode === 'login' && (
            <button type="button" onClick={() => switchMode('forgot')} className="self-end text-xs text-primary hover:underline">
              Lupa password?
            </button>
          )}
          {mode === 'register' && (
            <>
              <Field label="Kode organisasi (opsional, untuk bergabung ke tim yang sudah ada)">
                <Input value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="mis. DEMO2026" />
              </Field>
              {!joinCode && (
                <Field label="Nama organisasi baru">
                  <Input value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="mis. Pustik IT" />
                </Field>
              )}
            </>
          )}
          <Button type="submit" disabled={loading} className="mt-2">
            {loading ? 'Memproses…' : submitLabel}
          </Button>
          {mode === 'forgot' && (
            <Button type="button" variant="ghost" onClick={() => switchMode('login')}>Kembali ke halaman masuk</Button>
          )}
        </form>
      </div>
    </div>
  )
}
