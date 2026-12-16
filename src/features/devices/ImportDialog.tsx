import { useState } from 'react'
import { toast } from 'sonner'
import { FileDown, FileUp } from 'lucide-react'
import Papa from 'papaparse'
import { readSheet } from 'read-excel-file/browser'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { tableCls } from '@/components/ui/misc'
import { supabase } from '@/lib/supabase'
import { unwrap } from '@/lib/query'
import { downloadImportTemplate } from '@/lib/exporters'
import { useQueryClient } from '@tanstack/react-query'
import { useAllRooms, useApModels, useDevices, useFloors, useNetworkModels } from '@/features/api'
import { rowsToObjects, validateImport, type ParsedImportRow } from './importer'
import { isRuijieExport, ruijieToTemplate, type RuijieSummary } from './ruijie'
import { normalizeMac } from '@/lib/validators'
import type { TablesUpdate } from '@/types/database.types'
import { errorMessage } from '@/lib/utils'

export function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const floors = useFloors()
  const rooms = useAllRooms()
  const devices = useDevices()
  const apModels = useApModels()
  const netModels = useNetworkModels()
  const qc = useQueryClient()
  const [rows, setRows] = useState<ParsedImportRow[] | null>(null)
  const [fileName, setFileName] = useState('')
  const [saving, setSaving] = useState(false)
  const [objects, setObjects] = useState<Record<string, string>[] | null>(null)
  const [ruijie, setRuijie] = useState<RuijieSummary | null>(null)
  const [updateExisting, setUpdateExisting] = useState(true)

  function validate(objs: Record<string, string>[], update: boolean) {
    const list = devices.data ?? []
    const ip = (d: (typeof list)[number]) => (d.ip_address ? String(d.ip_address).replace(/\/32$/, '') : '')
    const existing = {
      macs: new Set(list.map((d) => normalizeMac(d.mac_address)).filter((x): x is string => !!x)),
      ips: new Set(list.map(ip).filter(Boolean)),
      serials: new Set(list.map((d) => d.serial_number).filter((x): x is string => !!x)),
      byMac: new Map(list.flatMap((d) => { const m = normalizeMac(d.mac_address); return m ? [[m, d.id] as const] : [] })),
      bySerial: new Map(list.flatMap((d) => (d.serial_number ? [[d.serial_number, d.id] as const] : []))),
      ipOwner: new Map(list.flatMap((d) => (ip(d) ? [[ip(d), d.id] as const] : []))),
    }
    setRows(
      validateImport(
        objs,
        (floors.data ?? []).map((f) => ({ id: f.id, name: f.name, buildingName: f.buildings?.name ?? '' })),
        rooms.data ?? [],
        existing,
        { catalog: { ap: apModels.data ?? [], net: netModels.data ?? [] }, updateExisting: update },
      ),
    )
  }

  async function onFile(file: File | undefined) {
    if (!file) return
    setFileName(file.name)
    try {
      let objs: Record<string, string>[]
      if (/\.xlsx$/i.test(file.name)) {
        const matrix = await readSheet(file)
        objs = rowsToObjects(matrix as unknown[][])
      } else {
        const text = await file.text()
        const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), { skipEmptyLines: true })
        objs = rowsToObjects(parsed.data)
      }
      if (!objs.length) return toast.error('File kosong atau header tidak ditemukan')
      if (isRuijieExport(objs)) {
        const conv = ruijieToTemplate(objs)
        objs = conv.rows
        setRuijie(conv.summary)
      } else setRuijie(null)
      setObjects(objs)
      validate(objs, updateExisting)
    } catch (err) {
      toast.error(`Gagal membaca file: ${errorMessage(err)}`)
    }
  }

  const valid = rows?.filter((r) => r.device) ?? []
  const invalid = rows?.filter((r) => !r.device) ?? []
  const toInsert = valid.filter((r) => !r.updateId)
  const toUpdate = valid.filter((r) => r.updateId)

  async function save() {
    if (!valid.length) return
    setSaving(true)
    try {
      if (toInsert.length) unwrap(await supabase.from('devices').insert(toInsert.map((r) => r.device!)).select('id'))
      for (const r of toUpdate) {
        const d = r.device!
        // perbarui data teknis saja; nama, lokasi, dan catatan yang sudah diatur di NetPlant tidak ditimpa
        const patch: TablesUpdate<'devices'> = {
          brand: d.brand, model: d.model, serial_number: d.serial_number, mac_address: d.mac_address, ip_address: d.ip_address, firmware: d.firmware,
          ...(d.ap_model_id ? { ap_model_id: d.ap_model_id } : {}),
          ...(d.network_model_id ? { network_model_id: d.network_model_id } : {}),
        }
        unwrap(await supabase.from('devices').update(patch).eq('id', r.updateId!).select('id'))
      }
      const radios = toInsert.flatMap((r) => r.radios.map((x) => ({ device_id: r.device!.id!, band: x.band, channel: x.channel, channel_width: 20 })))
      if (radios.length) unwrap(await supabase.from('ap_radios').insert(radios).select('id'))
      toast.success(
        [toInsert.length && `${toInsert.length} perangkat baru`, toUpdate.length && `${toUpdate.length} diperbarui`, radios.length && `${radios.length} radio`]
          .filter(Boolean)
          .join(', '),
      )
      qc.invalidateQueries({ queryKey: ['devices'] })
      qc.invalidateQueries({ queryKey: ['radios'] })
      setRows(null)
      setObjects(null)
      setRuijie(null)
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Import perangkat"
      description="Unggah CSV/Excel sesuai template NetPlant, atau langsung file ekspor daftar perangkat dari Ruijie Cloud. Data dicek dulu sebelum disimpan."
      className="max-w-4xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button disabled={!valid.length || saving} onClick={save}>
            {saving ? 'Menyimpan…' : toUpdate.length ? `Simpan ${toInsert.length} baru + ${toUpdate.length} pembaruan` : `Simpan ${valid.length} perangkat valid`}
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap gap-2">
        <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md bg-primary px-4 text-sm text-primary-foreground hover:bg-primary/90">
          <FileUp className="size-4" /> Pilih file
          <input type="file" accept=".csv,.xlsx,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        <Button variant="outline" onClick={downloadImportTemplate}><FileDown /> Unduh template CSV</Button>
        {fileName && <span className="self-center text-sm text-muted-foreground">{fileName}</span>}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Kolom: name, type, status, brand, model, serial_number, mac_address, ip_address, firmware, mount, install_date (YYYY-MM-DD),
        building, floor, room, channel_24, channel_5, channel_6 (pisahkan beberapa channel dengan "/"), notes.
      </p>
      {ruijie && (
        <div className="mt-4 rounded-md border border-sky-300 bg-sky-50 px-3 py-2 text-sm text-sky-900 dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-100">
          <p><b>Format ekspor Ruijie Cloud terdeteksi</b> — {ruijie.total} perangkat dari {ruijie.groups.length} grup.</p>
          <p className="mt-1 text-xs">
            Tipe ditebak dari model (RAP/AP = access point, ES/NBS = switch, EG = router), model dicocokkan dengan katalog, nama grup disimpan di catatan.
            Perangkat masuk ke daftar <i>Belum ditempatkan</i>; tempatkan di denah lewat editor. Channel tidak ada di file ekspor — isi di tab Channel.
          </p>
        </div>
      )}
      {rows && (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Badge tone="green">{toInsert.length} baru</Badge>
            {toUpdate.length > 0 && <Badge tone="blue">{toUpdate.length} diperbarui</Badge>}
            {invalid.length > 0 && <Badge tone="red">{invalid.length} bermasalah (dilewati)</Badge>}
            <label className="ml-auto flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={updateExisting}
                onChange={(e) => {
                  setUpdateExisting(e.target.checked)
                  if (objects) validate(objects, e.target.checked)
                }}
              />
              Perbarui perangkat yang sudah ada (MAC/serial sama)
            </label>
          </div>
          <div className={`${tableCls.wrap} mt-3 max-h-80 overflow-y-auto`}>
            <table className={tableCls.table}>
              <thead className="sticky top-0">
                <tr>
                  <th className={tableCls.th}>Baris</th>
                  <th className={tableCls.th}>Nama</th>
                  <th className={tableCls.th}>Hasil cek</th>
                  <th className={tableCls.th}>Tipe / model</th>
                  <th className={tableCls.th}>MAC / IP</th>
                  <th className={tableCls.th}>Lokasi</th>
                  <th className={tableCls.th}>Channel</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.line} className={r.device ? '' : 'bg-red-50 dark:bg-red-950/30'}>
                    <td className={tableCls.td}>{r.line}</td>
                    <td className={tableCls.td}>{r.raw.name || '—'}</td>
                    <td className={`${tableCls.td} min-w-56 whitespace-normal`}>
                      {r.device ? (
                        r.updateId ? <Badge tone="blue">Perbarui</Badge> : <Badge tone="green">Baru</Badge>
                      ) : (
                        <span className="text-xs text-destructive">{r.errors.join('; ')}</span>
                      )}
                    </td>
                    <td className={tableCls.td}>
                      {r.raw.type}
                      {r.raw.model && (
                        <span className="block text-xs text-muted-foreground">
                          {r.raw.model} {r.device && (r.catalogMatched ? '✓ katalog' : '— tidak ada di katalog')}
                        </span>
                      )}
                    </td>
                    <td className={`${tableCls.td} font-mono text-xs`}>{r.device?.mac_address ?? r.raw.mac_address}<br />{r.raw.ip_address}</td>
                    <td className={`${tableCls.td} whitespace-normal text-xs`}>{[r.raw.building, r.raw.floor, r.raw.room].filter(Boolean).join(' · ') || r.raw.notes?.replace(/^Grup Ruijie Cloud: /, 'Grup: ')}</td>
                    <td className={tableCls.td}>{r.radios.map((x) => `${x.band}:${x.channel}`).join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Dialog>
  )
}
