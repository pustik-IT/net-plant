import { useState } from 'react'
import { toast } from 'sonner'
import { Copy, Download, KeyRound, Plus, ShieldOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useAgentTokens, useCreateAgentToken, useRevokeAgentToken, type AgentToken } from '@/features/api'
import { ago, generateAgentToken, sha256Hex } from '@/lib/monitor'
import { errorMessage } from '@/lib/utils'

export const AGENT_URL = `${(import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') ?? ''}/functions/v1/agent`
const SCRIPT_URL = `${import.meta.env.BASE_URL}netplant-agent.py`

function CopyLine({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2 rounded-md bg-muted px-2 py-1.5 font-mono text-xs">
      <span className="flex-1 break-all">{text}</span>
      <button type="button" aria-label="Salin" className="rounded p-1 hover:bg-background" onClick={() => navigator.clipboard?.writeText(text).then(() => toast.success('Disalin'), () => undefined)}>
        <Copy className="size-3.5" />
      </button>
    </div>
  )
}

/** Pengelolaan token agen pemantau (khusus admin). */
export function AgentsCard() {
  const tokens = useAgentTokens()
  const create = useCreateAgentToken()
  const revoke = useRevokeAgentToken()
  const [name, setName] = useState('')
  const [created, setCreated] = useState<{ name: string; token: string } | null>(null)
  const [revoking, setRevoking] = useState<AgentToken | null>(null)

  async function add(e: React.FormEvent) {
    e.preventDefault()
    try {
      const token = generateAgentToken()
      await create.mutateAsync({ name: name.trim(), tokenHash: await sha256Hex(token), hint: `${token.slice(0, 8)}…${token.slice(-4)}` })
      setCreated({ name: name.trim(), token })
      setName('')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Card id="agen" className="lg:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><KeyRound className="size-4" /> Agen pemantau status perangkat</CardTitle>
        <CardDescription>
          Jalankan agen kecil (Python) di komputer dalam jaringan lokal. Agen melakukan ping ke IP setiap perangkat tiap 5 menit dan
          melaporkan online/offline ke NetPlant. Server cloud tidak bisa menjangkau IP lokal secara langsung, jadi agen ini yang bekerja dari dalam jaringan.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={add} className="flex flex-wrap gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama agen, mis. PC ruang server" maxLength={60} className="max-w-xs" />
          <Button type="submit" disabled={!name.trim() || create.isPending}><Plus /> Buat token agen</Button>
          <a href={SCRIPT_URL} download="netplant-agent.py" className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted">
            <Download className="size-4" /> Unduh netplant-agent.py
          </a>
        </form>

        {tokens.data?.length ? (
          <ul className="divide-y rounded-lg border text-sm">
            {tokens.data.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <span className="font-medium">{t.name}</span>
                <span className="font-mono text-xs text-muted-foreground">{t.token_hint}</span>
                {t.revoked_at ? <Badge tone="gray">dicabut</Badge> : t.last_used_at ? <Badge tone="green">aktif · {ago(t.last_used_at)}</Badge> : <Badge tone="yellow">belum pernah melapor</Badge>}
                {!t.revoked_at && (
                  <Button size="sm" variant="ghost" className="ml-auto text-destructive" onClick={() => setRevoking(t)}><ShieldOff /> Cabut</Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Belum ada agen.</p>
        )}

        <details className="rounded-lg border p-3 text-sm">
          <summary className="cursor-pointer font-medium">Cara memasang agen</summary>
          <ol className="mt-2 list-decimal space-y-2 pl-5">
            <li>Siapkan komputer yang selalu menyala di jaringan yang sama dengan perangkat (Windows/Linux/macOS, Python 3.8+).</li>
            <li>Unduh <code>netplant-agent.py</code> dan buat token agen di atas.</li>
            <li>Uji sekali tanpa mengirim:
              <CopyLine text={`python3 netplant-agent.py --url ${AGENT_URL} --token npa_TOKEN_ANDA --once --dry-run -v`} />
            </li>
            <li>Jalankan terus-menerus (Linux: systemd/cron; Windows: Task Scheduler "At startup"):
              <CopyLine text={`python3 netplant-agent.py --url ${AGENT_URL} --token npa_TOKEN_ANDA`} />
            </li>
            <li>Opsional: tambahkan <code>--scan --location "Ruang server"</code> agar agen juga mengunggah scan WiFi ke WiFi Analyzer (butuh kartu WiFi; Windows netsh / Linux nmcli).</li>
          </ol>
          <p className="mt-2 text-xs text-muted-foreground">Agen hanya keluar ke internet (HTTPS) — tidak perlu membuka port. Perangkat yang tidak ingin dipantau bisa dimatikan pemantauannya di detail perangkat.</p>
        </details>
      </CardContent>

      <Dialog
        open={!!created}
        onClose={() => setCreated(null)}
        title={`Token untuk "${created?.name}"`}
        description="Salin sekarang — token hanya ditampilkan sekali. Yang disimpan di NetPlant hanya sidik jari (hash)-nya."
        footer={<Button onClick={() => setCreated(null)}>Sudah saya salin</Button>}
      >
        {created && (
          <div className="space-y-3">
            <CopyLine text={created.token} />
            <p className="text-sm">Perintah lengkap:</p>
            <CopyLine text={`python3 netplant-agent.py --url ${AGENT_URL} --token ${created.token}`} />
          </div>
        )}
      </Dialog>
      <ConfirmDialog
        open={!!revoking}
        onClose={() => setRevoking(null)}
        title={`Cabut token "${revoking?.name}"?`}
        message="Agen yang memakai token ini tidak bisa lagi melapor. Tindakan ini tidak bisa dibatalkan — buat token baru bila diperlukan."
        confirmLabel="Cabut"
        loading={revoke.isPending}
        onConfirm={async () => {
          try {
            await revoke.mutateAsync(revoking!.id)
            setRevoking(null)
            toast.success('Token dicabut')
          } catch (err) {
            toast.error(errorMessage(err))
          }
        }}
      />
    </Card>
  )
}
