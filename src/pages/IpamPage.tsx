import { Fragment, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ChevronDown, ChevronRight, Copy, Network, Pencil, Plus, Trash2, Wifi } from 'lucide-react'
import { PageContainer } from '@/components/layout/AppLayout'
import { EmptyState, PageHeader, PageLoader, tableCls } from '@/components/ui/misc'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import {
  useDeleteSsid, useDeleteVlan, useDevices, useSaveSsid, useSaveVlan, useSsids, useVlans, type Ssid, type Vlan,
} from '@/features/api'
import { inSubnet, ipToInt, nextFreeIp, parseCidr, subnetOf, usableCount } from '@/lib/ipam'
import { DEVICE_TYPE_LABEL } from '@/lib/constants'
import { cn, errorMessage } from '@/lib/utils'
import type { Enums } from '@/types/database.types'

const BANDS: Enums<'wifi_band'>[] = ['2.4GHz', '5GHz', '6GHz']

// ---------------- Dialog VLAN ----------------
function VlanDialog({ vlan, onClose }: { vlan: Vlan | null; onClose: () => void }) {
  const save = useSaveVlan()
  const [f, setF] = useState({
    vlan_id: vlan ? String(vlan.vlan_id) : '',
    name: vlan?.name ?? '',
    subnet: vlan?.subnet ?? '',
    gateway: vlan?.gateway ?? '',
    dhcp_start: vlan?.dhcp_start ?? '',
    dhcp_end: vlan?.dhcp_end ?? '',
    notes: vlan?.notes ?? '',
  })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((s) => ({ ...s, [k]: e.target.value }))
  const subnet = f.subnet.trim() ? parseCidr(f.subnet) : null
  const errors: Partial<Record<keyof typeof f, string>> = {}
  const vid = Number(f.vlan_id)
  if (!Number.isInteger(vid) || vid < 1 || vid > 4094) errors.vlan_id = 'VLAN ID 1–4094'
  if (!f.name.trim()) errors.name = 'Wajib diisi'
  if (f.subnet.trim() && !subnet) errors.subnet = 'Format CIDR, mis. 10.10.1.0/24'
  for (const k of ['gateway', 'dhcp_start', 'dhcp_end'] as const) {
    if (!f[k].trim()) continue
    if (ipToInt(f[k]) == null) errors[k] = 'Alamat IPv4 tidak valid'
    else if (subnet && !inSubnet(f[k], subnet)) errors[k] = `Di luar ${subnet.cidr}`
  }
  if (!errors.dhcp_start && !errors.dhcp_end && f.dhcp_start && f.dhcp_end && (ipToInt(f.dhcp_start) ?? 0) > (ipToInt(f.dhcp_end) ?? 0)) errors.dhcp_end = 'Harus ≥ awal DHCP'
  const valid = Object.keys(errors).length === 0

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!valid) return
    try {
      await save.mutateAsync({
        id: vlan?.id,
        vlan_id: vid,
        name: f.name.trim(),
        subnet: subnet?.cidr ?? null,
        gateway: f.gateway.trim() || null,
        dhcp_start: f.dhcp_start.trim() || null,
        dhcp_end: f.dhcp_end.trim() || null,
        notes: f.notes.trim() || null,
      })
      toast.success('VLAN disimpan')
      onClose()
    } catch (err) {
      const msg = errorMessage(err)
      toast.error(msg.includes('vlans_org_vid_uniq') ? `VLAN ${vid} sudah ada` : msg)
    }
  }

  return (
    <Dialog open onClose={onClose} title={vlan ? `Edit VLAN ${vlan.vlan_id}` : 'Tambah VLAN'}>
      <form onSubmit={submit} className="grid grid-cols-2 gap-3">
        <Field label="VLAN ID" error={f.vlan_id ? errors.vlan_id : undefined}><Input type="number" min={1} max={4094} value={f.vlan_id} onChange={set('vlan_id')} required /></Field>
        <Field label="Nama" error={errors.name && f.name ? errors.name : undefined}><Input value={f.name} onChange={set('name')} placeholder="Staf" required /></Field>
        <Field label="Subnet (CIDR)" error={errors.subnet} className="col-span-2">
          <Input value={f.subnet} onChange={set('subnet')} placeholder="10.10.1.0/24" className="font-mono" />
          {subnet && <p className="mt-1 text-xs text-muted-foreground">{usableCount(subnet)} alamat host · {subnet.cidr}</p>}
        </Field>
        <Field label="Gateway" error={errors.gateway} className="col-span-2"><Input value={f.gateway} onChange={set('gateway')} placeholder="10.10.1.1" className="font-mono" /></Field>
        <Field label="Awal DHCP" error={errors.dhcp_start}><Input value={f.dhcp_start} onChange={set('dhcp_start')} placeholder="10.10.1.100" className="font-mono" /></Field>
        <Field label="Akhir DHCP" error={errors.dhcp_end}><Input value={f.dhcp_end} onChange={set('dhcp_end')} placeholder="10.10.1.250" className="font-mono" /></Field>
        <Field label="Catatan" className="col-span-2"><Textarea value={f.notes} onChange={set('notes')} /></Field>
        <div className="col-span-2 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" disabled={!valid || save.isPending}>Simpan</Button>
        </div>
      </form>
    </Dialog>
  )
}

// ---------------- Dialog SSID ----------------
function SsidEditDialog({ ssid, vlans, onClose }: { ssid: Ssid | null; vlans: Vlan[]; onClose: () => void }) {
  const save = useSaveSsid()
  const [name, setName] = useState(ssid?.name ?? '')
  const [vlanId, setVlanId] = useState(ssid?.vlan_id ?? '')
  const [security, setSecurity] = useState(ssid?.security ?? 'WPA2-Personal')
  const [bands, setBands] = useState<Enums<'wifi_band'>[]>(ssid?.bands ?? ['2.4GHz', '5GHz'])
  const [hidden, setHidden] = useState(ssid?.hidden ?? false)
  const [notes, setNotes] = useState(ssid?.notes ?? '')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    try {
      await save.mutateAsync({ id: ssid?.id, name: name.trim(), vlan_id: vlanId || null, security: security || null, bands, hidden, notes: notes.trim() || null })
      toast.success('SSID disimpan')
      onClose()
    } catch (err) {
      const msg = errorMessage(err)
      toast.error(msg.includes('ssids_name_uniq') ? 'SSID dengan nama ini sudah ada' : msg)
    }
  }

  return (
    <Dialog open onClose={onClose} title={ssid ? `Edit SSID ${ssid.name}` : 'Tambah SSID'}>
      <form onSubmit={submit} className="grid grid-cols-2 gap-3">
        <Field label="Nama SSID" className="col-span-2"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={32} required /></Field>
        <Field label="VLAN">
          <Select value={vlanId} onChange={(e) => setVlanId(e.target.value)}>
            <option value="">— tanpa VLAN —</option>
            {vlans.map((v) => <option key={v.id} value={v.id}>{v.vlan_id} · {v.name}</option>)}
          </Select>
        </Field>
        <Field label="Keamanan">
          <Select value={security} onChange={(e) => setSecurity(e.target.value)}>
            {['Open', 'OWE (Enhanced Open)', 'WPA2-Personal', 'WPA3-Personal', 'WPA2/WPA3-Personal', 'WPA2-Enterprise', 'WPA3-Enterprise', 'Captive portal'].map((s) => <option key={s}>{s}</option>)}
          </Select>
        </Field>
        <fieldset className="col-span-2 flex flex-wrap items-center gap-4 text-sm">
          <legend className="mb-1 text-sm font-medium">Band</legend>
          {BANDS.map((b) => (
            <label key={b} className="flex items-center gap-1.5">
              <input type="checkbox" checked={bands.includes(b)} onChange={(e) => setBands((s) => (e.target.checked ? [...s, b] : s.filter((x) => x !== b)))} /> {b}
            </label>
          ))}
          <label className="ml-auto flex items-center gap-1.5"><input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /> SSID tersembunyi</label>
        </fieldset>
        <Field label="Catatan" className="col-span-2"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <div className="col-span-2 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" disabled={!name.trim() || save.isPending}>Simpan</Button>
        </div>
      </form>
    </Dialog>
  )
}

// ---------------- Halaman ----------------
export default function IpamPage() {
  const { canWrite, isAdmin } = useAuth()
  const vlansQ = useVlans()
  const devicesQ = useDevices()
  const ssidsQ = useSsids()
  const delVlan = useDeleteVlan()
  const delSsid = useDeleteSsid()
  const [editVlan, setEditVlan] = useState<Vlan | null | undefined>(undefined)
  const [editSsid, setEditSsid] = useState<Ssid | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<{ kind: 'vlan'; v: Vlan } | { kind: 'ssid'; v: Ssid } | null>(null)
  const [open, setOpen] = useState<string | null>(null)

  const vlans = useMemo(() => vlansQ.data ?? [], [vlansQ.data])
  const withIp = useMemo(() => (devicesQ.data ?? []).filter((d) => d.ip_address), [devicesQ.data])
  const outside = withIp.filter((d) => ipToInt(String(d.ip_address)) != null && !subnetOf(String(d.ip_address), vlans))

  const rows = vlans.map((v) => {
    const s = parseCidr(v.subnet)
    const devs = s ? withIp.filter((d) => subnetOf(String(d.ip_address), vlans)?.id === v.id) : []
    // gateway dihitung sekali (sering juga terdaftar sebagai IP router)
    const used = devs.length + (v.gateway && !devs.some((d) => String(d.ip_address) === v.gateway) ? 1 : 0)
    const dhcp = v.dhcp_start && v.dhcp_end ? (ipToInt(v.dhcp_end)! - ipToInt(v.dhcp_start)! + 1) : 0
    return {
      v, s, devs, used, dhcp,
      total: s ? usableCount(s) : 0,
      next: s ? nextFreeIp(s, devs.map((d) => String(d.ip_address)), { gateway: v.gateway, dhcpStart: v.dhcp_start, dhcpEnd: v.dhcp_end }) : null,
      ssids: (ssidsQ.data ?? []).filter((x) => x.vlan_id === v.id).map((x) => x.name),
    }
  })

  // jumlah AP yang memancarkan tiap SSID (dari daftar SSID di radio)
  const apCount = (name: string) => (devicesQ.data ?? []).filter((d) => d.ap_radios.some((r) => r.ssid_list?.includes(name))).length

  if (vlansQ.isLoading || devicesQ.isLoading) return <PageLoader />

  return (
    <PageContainer>
      <PageHeader
        title="IP, VLAN & SSID"
        description="Kelola subnet tiap VLAN, pantau pemakaian alamat IP, dan petakan SSID ke VLAN."
        actions={canWrite && <Button onClick={() => setEditVlan(null)}><Plus /> Tambah VLAN</Button>}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">VLAN</div><div className="text-2xl font-semibold tabular-nums">{vlans.length}</div></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">Perangkat ber-IP</div><div className="text-2xl font-semibold tabular-nums">{withIp.length}</div></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">IP di luar subnet terdaftar</div><div className={cn('text-2xl font-semibold tabular-nums', outside.length && 'text-amber-600')}>{outside.length}</div></CardContent></Card>
        <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">SSID</div><div className="text-2xl font-semibold tabular-nums">{ssidsQ.data?.length ?? 0}</div></CardContent></Card>
      </div>

      {!vlans.length ? (
        <EmptyState icon={<Network className="size-8" />} title="Belum ada VLAN" description="Tambahkan VLAN beserta subnet-nya untuk memantau pemakaian IP." />
      ) : (
        <div className={`${tableCls.wrap} mb-6`}>
          <table className={tableCls.tableActions}>
            <thead>
              <tr>
                <th className={tableCls.th} />
                <th className={tableCls.th}>VLAN</th>
                <th className={tableCls.th}>Subnet</th>
                <th className={tableCls.th}>Gateway</th>
                <th className={tableCls.th}>DHCP</th>
                <th className={tableCls.th}>Pemakaian IP statis</th>
                <th className={tableCls.th}>IP bebas berikutnya</th>
                <th className={tableCls.th}>SSID</th>
                <th className={tableCls.th} />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const pool = Math.max(1, r.total - r.dhcp) // alamat statis = semua host dikurangi rentang DHCP
                const pct = r.total ? Math.round((r.used / pool) * 100) : 0
                const expanded = open === r.v.id
                return (
                  <Fragment key={r.v.id}>
                    <tr className="cursor-pointer hover:bg-muted/40" onClick={() => setOpen(expanded ? null : r.v.id)}>
                      <td className={tableCls.td}>{r.devs.length > 0 && (expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />)}</td>
                      <td className={tableCls.td}><span className="font-semibold tabular-nums">{r.v.vlan_id}</span> <span className="text-muted-foreground">{r.v.name}</span></td>
                      <td className={`${tableCls.td} font-mono text-xs`}>{r.v.subnet ?? '—'}</td>
                      <td className={`${tableCls.td} font-mono text-xs`}>{r.v.gateway ?? '—'}</td>
                      <td className={`${tableCls.td} font-mono text-xs`}>{r.v.dhcp_start && r.v.dhcp_end ? `${r.v.dhcp_start} – ${r.v.dhcp_end}` : '—'}</td>
                      <td className={tableCls.td}>
                        {r.s ? (
                          <div className="min-w-40">
                            <div className="flex justify-between text-xs tabular-nums"><span>{r.used} / {pool}</span><span>{pct}%</span></div>
                            <div className="mt-1 h-1.5 rounded-full bg-muted"><div className={cn('h-1.5 rounded-full', pct >= 90 ? 'bg-red-500' : pct >= 75 ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${Math.max(2, Math.min(100, pct))}%` }} /></div>
                          </div>
                        ) : '—'}
                      </td>
                      <td className={`${tableCls.td} font-mono text-xs`}>
                        {r.next ? (
                          <button className="inline-flex items-center gap-1 hover:text-primary" title="Salin" onClick={(e) => { e.stopPropagation(); navigator.clipboard?.writeText(r.next!).then(() => toast.success(`${r.next} disalin`), () => undefined) }}>
                            {r.next} <Copy className="size-3" />
                          </button>
                        ) : r.s ? <Badge tone="red">penuh</Badge> : '—'}
                      </td>
                      <td className={`${tableCls.td} text-xs`}>{r.ssids.join(', ') || '—'}</td>
                      <td className={`${tableCls.td} text-right`} onClick={(e) => e.stopPropagation()}>
                        {canWrite && <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => setEditVlan(r.v)}><Pencil /></Button>}
                        {isAdmin && <Button size="icon" variant="ghost" className="text-destructive" aria-label="Hapus" onClick={() => setDeleting({ kind: 'vlan', v: r.v })}><Trash2 /></Button>}
                      </td>
                    </tr>
                    {expanded && r.devs.length > 0 && (
                      <tr>
                        <td colSpan={9} className="bg-muted/30 px-6 py-2">
                          <div className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
                            {[...r.devs].sort((a, b) => (ipToInt(String(a.ip_address)) ?? 0) - (ipToInt(String(b.ip_address)) ?? 0)).map((d) => (
                              <div key={d.id} className="flex justify-between gap-2">
                                <span className="truncate">{d.name} <span className="text-xs text-muted-foreground">{DEVICE_TYPE_LABEL[d.type]}</span></span>
                                <span className="font-mono text-xs">{String(d.ip_address)}</span>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {outside.length > 0 && (
        <Card className="mb-6 border-amber-300 dark:border-amber-800">
          <CardHeader><CardTitle>IP di luar subnet terdaftar</CardTitle></CardHeader>
          <CardContent>
            <p className="mb-2 text-sm text-muted-foreground">Perangkat ini memakai IP yang tidak masuk subnet VLAN mana pun — mungkin salah ketik atau VLAN-nya belum didaftarkan.</p>
            <div className="flex flex-wrap gap-2 text-sm">
              {outside.map((d) => <Badge key={d.id} tone="yellow">{d.name} · <span className="font-mono">{String(d.ip_address)}</span></Badge>)}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2"><Wifi className="size-4" /> SSID</CardTitle>
          {canWrite && <Button size="sm" variant="outline" onClick={() => setEditSsid(null)}><Plus /> Tambah SSID</Button>}
        </CardHeader>
        <CardContent>
          {!ssidsQ.data?.length ? (
            <p className="text-sm text-muted-foreground">Belum ada SSID. SSID juga dipakai WiFi Analyzer untuk mengenali jaringan milik sendiri.</p>
          ) : (
            <div className={tableCls.wrap}>
              <table className={tableCls.tableActions}>
                <thead>
                  <tr>
                    <th className={tableCls.th}>SSID</th>
                    <th className={tableCls.th}>VLAN</th>
                    <th className={tableCls.th}>Keamanan</th>
                    <th className={tableCls.th}>Band</th>
                    <th className={tableCls.th}>AP memancarkan</th>
                    <th className={tableCls.th} />
                  </tr>
                </thead>
                <tbody>
                  {ssidsQ.data.map((s) => {
                    const v = vlans.find((x) => x.id === s.vlan_id)
                    return (
                      <tr key={s.id}>
                        <td className={`${tableCls.td} font-medium`}>{s.name}{s.hidden && <Badge tone="gray" className="ml-2">tersembunyi</Badge>}</td>
                        <td className={tableCls.td}>{v ? `${v.vlan_id} · ${v.name}` : '—'}</td>
                        <td className={tableCls.td}>{s.security ?? '—'}</td>
                        <td className={tableCls.td}><div className="flex gap-1">{(s.bands ?? []).map((b) => <Badge key={b} tone="blue">{b}</Badge>)}</div></td>
                        <td className={`${tableCls.td} tabular-nums`}>{apCount(s.name)}</td>
                        <td className={`${tableCls.td} text-right`}>
                          {canWrite && <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => setEditSsid(s)}><Pencil /></Button>}
                          {canWrite && <Button size="icon" variant="ghost" className="text-destructive" aria-label="Hapus" onClick={() => setDeleting({ kind: 'ssid', v: s })}><Trash2 /></Button>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground">Jumlah AP dihitung dari daftar SSID di data radio tiap AP (tab Channel).</p>
        </CardContent>
      </Card>

      {editVlan !== undefined && <VlanDialog vlan={editVlan} onClose={() => setEditVlan(undefined)} />}
      {editSsid !== undefined && <SsidEditDialog ssid={editSsid} vlans={vlans} onClose={() => setEditSsid(undefined)} />}
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title={deleting?.kind === 'vlan' ? `Hapus VLAN ${deleting.v.vlan_id}?` : `Hapus SSID ${deleting?.v.name}?`}
        message={deleting?.kind === 'vlan' ? 'SSID yang memakai VLAN ini akan dilepas dari VLAN. Data IP perangkat tidak berubah.' : 'SSID dihapus dari daftar organisasi. Data radio AP tidak berubah.'}
        loading={delVlan.isPending || delSsid.isPending}
        onConfirm={async () => {
          try {
            if (deleting?.kind === 'vlan') await delVlan.mutateAsync(deleting.v.id)
            else if (deleting?.kind === 'ssid') await delSsid.mutateAsync(deleting.v.id)
            setDeleting(null)
          } catch (err) {
            toast.error(errorMessage(err))
          }
        }}
      />
    </PageContainer>
  )
}
