import { useState } from 'react'
import { Navigate } from 'react-router'
import { toast } from 'sonner'
import { Wifi } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { Tabs } from '@/components/ui/misc'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/utils'

type Mode = 'login' | 'register' | 'magic'

export default function LoginPage() {
  const { session } = useAuth()
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [orgName, setOrgName] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [loading, setLoading] = useState(false)

  if (session) return <Navigate to="/" replace />

  const redirectTo = window.location.origin + import.meta.env.BASE_URL

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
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
        if (!data.session) toast.success('Pendaftaran berhasil. Cek email untuk konfirmasi akun.')
      } else {
        const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } })
        if (error) throw error
        toast.success('Magic link terkirim. Cek email Anda.')
      }
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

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
        <Tabs<Mode>
          value={mode}
          onChange={setMode}
          items={[
            { value: 'login', label: 'Masuk' },
            { value: 'register', label: 'Daftar' },
            { value: 'magic', label: 'Magic link' },
          ]}
        />
        <form onSubmit={submit} className="mt-5 flex flex-col gap-3">
          {mode === 'register' && (
            <Field label="Nama lengkap">
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </Field>
          )}
          <Field label="Email">
            <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          {mode !== 'magic' && (
            <Field label="Password">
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
            {loading ? 'Memproses…' : mode === 'login' ? 'Masuk' : mode === 'register' ? 'Daftar' : 'Kirim magic link'}
          </Button>
        </form>
      </div>
    </div>
  )
}
