import { useState } from 'react'
import { toast } from 'sonner'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { supabase } from '@/lib/supabase'
import { useAuth } from './AuthProvider'
import { authErrorMessage } from './authErrors'

/** Muncul setelah user membuka tautan reset password dari email */
export function ResetPasswordDialog() {
  const { passwordRecovery, endPasswordRecovery } = useAuth()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [loading, setLoading] = useState(false)
  if (!passwordRecovery) return null
  const mismatch = pw2.length > 0 && pw !== pw2
  return (
    <Dialog
      open
      onClose={endPasswordRecovery}
      title="Buat password baru"
      footer={
        <Button
          disabled={loading || pw.length < 6 || pw !== pw2}
          onClick={async () => {
            setLoading(true)
            const { error } = await supabase.auth.updateUser({ password: pw })
            setLoading(false)
            if (error) return toast.error(authErrorMessage(error))
            toast.success('Password berhasil diperbarui')
            endPasswordRecovery()
          }}
        >
          Simpan password
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="Password baru (min. 6 karakter)">
          <Input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
        </Field>
        <Field label="Ulangi password" error={mismatch ? 'Password tidak sama' : undefined}>
          <Input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  )
}
