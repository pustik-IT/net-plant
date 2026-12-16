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
import { useAllRooms, useDevices, useFloors } from '@/features/api'
import { rowsToObjects, validateImport, type ParsedImportRow } from './importer'
import { errorMessage } from '@/lib/utils'

export function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const floors = useFloors()
  const rooms = useAllRooms()
  const devices = useDevices()
  const qc = useQueryClient()
  const [rows, setRows] = useState<ParsedImportRow[] | null>(null)
  const [fileName, setFileName] = useState('')
  const [saving, setSaving] = useState(false)

  async function onFile(file: File | undefined) {
    if (!file) return
    setFileName(file.name)
    try {
      let objects: Record<string, string>[]
      if (/\.xlsx$/i.test(file.name)) {
        const matrix = await readSheet(file)
        objects = rowsToObjects(matrix as unknown[][])
      } else {
        const text = await file.text()
        const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), { skipEmptyLines: true })
        objects = rowsToObjects(parsed.data)
      }
      if (!objects.length) return toast.error('File kosong atau header tidak ditemukan')
      const existing = {
        macs: new Set((devices.data ?? []).map((d) => d.mac_address).filter((x): x is string => !!x)),
        ips: new Set((devices.data ?? []).map((d) => (d.ip_address ? String(d.ip_address) : '')).filter(Boolean)),
        serials: new Set((devices.data ?? []).map((d) => d.serial_number).filter((x): x is string => !!x)),
      }
      setRows(
        validateImport(
          objects,
          (floors.data ?? []).map((f) => ({ id: f.id, name: f.name, buildingName: f.buildings?.name ?? '' })),
          rooms.data ?? [],
          existing,
        ),
      )
    } catch (err) {
      toast.error(`Gagal membaca file: ${errorMessage(err)}`)
    }
  }

  const valid = rows?.filter((r) => r.device) ?? []
  const invalid = rows?.filter((r) => !r.device) ?? []

  async function save() {
    if (!valid.length) return
    setSaving(true)
    try {
      unwrap(await supabase.from('devices').insert(valid.map((r) => r.device!)).select('id'))
      const radios = valid.flatMap((r) => r.radios.map((x) => ({ device_id: r.device!.id!, band: x.band, channel: x.channel, channel_width: 20 })))
      if (radios.length) unwrap(await supabase.from('ap_radios').insert(radios).select('id'))
      toast.success(`${valid.length} perangkat diimpor${radios.length ? `, ${radios.length} radio` : ''}`)
      qc.invalidateQueries({ queryKey: ['devices'] })
      qc.invalidateQueries({ queryKey: ['radios'] })
      setRows(null)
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
      description="Unggah CSV atau Excel (.xlsx) dengan kolom sesuai template. Data dicek dulu sebelum disimpan."
      className="max-w-4xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button disabled={!valid.length || saving} onClick={save}>
            {saving ? 'Menyimpan…' : `Simpan ${valid.length} perangkat valid`}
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
      {rows && (
        <>
          <div className="mt-4 flex gap-2">
            <Badge tone="green">{valid.length} valid</Badge>
            {invalid.length > 0 && <Badge tone="red">{invalid.length} bermasalah (dilewati)</Badge>}
          </div>
          <div className={`${tableCls.wrap} mt-3 max-h-80 overflow-y-auto`}>
            <table className={tableCls.table}>
              <thead className="sticky top-0">
                <tr>
                  <th className={tableCls.th}>Baris</th>
                  <th className={tableCls.th}>Nama</th>
                  <th className={tableCls.th}>Hasil cek</th>
                  <th className={tableCls.th}>Tipe</th>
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
                      {r.device ? <Badge tone="green">OK</Badge> : <span className="text-xs text-destructive">{r.errors.join('; ')}</span>}
                    </td>
                    <td className={tableCls.td}>{r.raw.type}</td>
                    <td className={`${tableCls.td} font-mono text-xs`}>{r.raw.mac_address}<br />{r.raw.ip_address}</td>
                    <td className={tableCls.td}>{[r.raw.building, r.raw.floor, r.raw.room].filter(Boolean).join(' · ')}</td>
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
