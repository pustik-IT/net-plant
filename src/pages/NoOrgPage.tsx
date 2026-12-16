import { useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import { errorMessage } from '@/lib/utils'

/** Ditampilkan bila user dikeluarkan dari organisasi */
export default function NoOrgPage() {
  const { refreshProfile, signOut } = useAuth()
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  async function join() {
    setLoading(true)
    const { error } = await supabase.rpc('join_organization', { p_code: code })
    setLoading(false)
    if (error) return toast.error(errorMessage(error))
    toast.success('Berhasil bergabung')
    await refreshProfile()
  }
  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border bg-card p-6 shadow-sm">
        <h1 className="text-lg font-semibold">Anda belum tergabung di organisasi</h1>
        <p className="mt-1 text-sm text-muted-foreground">Minta kode organisasi dari admin tim Anda.</p>
        <Field label="Kode organisasi" className="mt-4">
          <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
        </Field>
        <div className="mt-4 flex gap-2">
          <Button onClick={join} disabled={!code || loading}>Gabung</Button>
          <Button variant="ghost" onClick={signOut}>Keluar</Button>
        </div>
      </div>
    </div>
  )
}
