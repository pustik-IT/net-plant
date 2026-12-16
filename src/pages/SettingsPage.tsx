import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { Copy, RefreshCw, UserMinus } from 'lucide-react'
import { PageContainer } from '@/components/layout/AppLayout'
import { PageHeader, tableCls } from '@/components/ui/misc'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AgentsCard } from '@/features/monitor/AgentsCard'
import { BackupCard } from '@/features/backup/BackupCard'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Field, Input, Select } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/features/auth/AuthProvider'
import { useMembers, type Profile } from '@/features/api'
import { supabase } from '@/lib/supabase'
import { unwrap } from '@/lib/query'
import { ROLE_LABEL } from '@/lib/constants'
import { Constants, type Enums } from '@/types/database.types'
import { errorMessage } from '@/lib/utils'

export default function SettingsPage() {
  const { profile, organization, isAdmin, refreshProfile } = useAuth()
  const members = useMembers()
  const qc = useQueryClient()
  const [fullName, setFullName] = useState(profile?.full_name ?? '')
  const [orgName, setOrgName] = useState(organization?.name ?? '')
  const [joinCode, setJoinCode] = useState('')
  const [removing, setRemoving] = useState<Profile | null>(null)

  useEffect(() => setFullName(profile?.full_name ?? ''), [profile?.full_name])
  useEffect(() => setOrgName(organization?.name ?? ''), [organization?.name])

  async function run(fn: () => Promise<unknown>, ok: string) {
    try {
      await fn()
      toast.success(ok)
      await refreshProfile()
      qc.invalidateQueries({ queryKey: ['members'] })
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()

  return (
    <PageContainer className="max-w-4xl">
      <PageHeader title="Pengaturan" />
      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader><CardTitle>Profil saya</CardTitle><CardDescription>{profile?.email} · {profile ? ROLE_LABEL[profile.role] : ''}</CardDescription></CardHeader>
          <CardContent className="flex flex-wrap items-end gap-2">
            <Field label="Nama lengkap" className="min-w-64 flex-1">
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </Field>
            <Button
              onClick={() => run(async () => unwrap(await supabase.from('profiles').update({ full_name: fullName || null }).eq('id', profile!.id).select()), 'Profil disimpan')}
            >
              Simpan
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Organisasi</CardTitle>
            <CardDescription>Bagikan kode organisasi agar anggota tim bisa bergabung saat mendaftar (otomatis sebagai Viewer).</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Nama organisasi" className="min-w-64 flex-1">
                <Input value={orgName} onChange={(e) => setOrgName(e.target.value)} disabled={!isAdmin} />
              </Field>
              {isAdmin && (
                <Button onClick={() => run(async () => unwrap(await supabase.from('organizations').update({ name: orgName }).eq('id', organization!.id).select()), 'Organisasi disimpan')}>
                  Simpan
                </Button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted-foreground">Kode organisasi:</span>
              <code className="rounded bg-muted px-3 py-1 font-mono text-lg tracking-widest">{organization?.join_code}</code>
              <Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(organization?.join_code ?? '').then(() => toast.success('Kode disalin'))}>
                <Copy /> Salin
              </Button>
              {isAdmin && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => run(async () => unwrap(await supabase.from('organizations').update({ join_code: newCode() }).eq('id', organization!.id).select()), 'Kode baru dibuat; kode lama tidak berlaku')}
                >
                  <RefreshCw /> Buat kode baru
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Anggota tim</CardTitle><CardDescription>Admin: semua akses · Teknisi: tambah & ubah data · Viewer: hanya lihat</CardDescription></CardHeader>
          <CardContent>
            <div className={tableCls.wrap}>
              <table className={tableCls.tableActions}>
                <thead>
                  <tr>
                    <th className={tableCls.th}>Nama</th>
                    <th className={tableCls.th}>Email</th>
                    <th className={tableCls.th}>Role</th>
                    <th className={tableCls.th} />
                  </tr>
                </thead>
                <tbody>
                  {members.data?.map((m) => (
                    <tr key={m.id}>
                      <td className={tableCls.td}>{m.full_name || '—'} {m.id === profile?.id && <Badge>Anda</Badge>}</td>
                      <td className={tableCls.td}>{m.email}</td>
                      <td className={tableCls.td}>
                        {isAdmin && m.id !== profile?.id ? (
                          <Select
                            className="h-8 w-32"
                            value={m.role}
                            onChange={(e) =>
                              run(async () => unwrap(await supabase.from('profiles').update({ role: e.target.value as Enums<'user_role'> }).eq('id', m.id).select()), 'Role diperbarui')
                            }
                          >
                            {Constants.public.Enums.user_role.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                          </Select>
                        ) : (
                          ROLE_LABEL[m.role]
                        )}
                      </td>
                      <td className={`${tableCls.td} text-right`}>
                        {isAdmin && m.id !== profile?.id && (
                          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setRemoving(m)}><UserMinus /> Keluarkan</Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Pindah organisasi</CardTitle><CardDescription>Gabung ke organisasi lain memakai kodenya. Anda akan menjadi Viewer di sana.</CardDescription></CardHeader>
          <CardContent className="flex flex-wrap items-end gap-2">
            <Field label="Kode organisasi" className="w-56">
              <Input value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} />
            </Field>
            <Button
              variant="outline"
              disabled={!joinCode}
              onClick={() =>
                run(async () => {
                  const { error } = await supabase.rpc('join_organization', { p_code: joinCode })
                  if (error) throw error
                  qc.clear()
                }, 'Berhasil pindah organisasi')
              }
            >
              Gabung
            </Button>
          </CardContent>
        </Card>
        {isAdmin && <AgentsCard />}
        {isAdmin && <BackupCard />}
      </div>
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Keluarkan anggota?"
        message={`${removing?.full_name || removing?.email} tidak akan bisa mengakses data organisasi ini lagi.`}
        confirmLabel="Keluarkan"
        onConfirm={() =>
          run(async () => {
            unwrap(await supabase.from('profiles').update({ organization_id: null }).eq('id', removing!.id).select())
            setRemoving(null)
          }, 'Anggota dikeluarkan')
        }
      />
    </PageContainer>
  )
}
