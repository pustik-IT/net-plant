import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import Papa from 'papaparse'
import writeXlsxFile, { type Row } from 'write-excel-file/browser'
import type { Cable, DeviceWithRelations, Floor } from '@/features/api'
import { CABLE_COLOR, DEVICE_TYPE_COLOR, DEVICE_TYPE_LABEL, MOUNT_LABEL, STATUS_LABEL } from './constants'
import type { ChannelConflict } from './channel-utils'

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

const today = () => new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

// ---------------- Denah ke PDF ----------------
export function exportFloorPdf(opts: {
  buildingName: string
  floor: Floor
  imageDataUrl: string
  devices: DeviceWithRelations[]
  cables: Cable[]
}) {
  const { buildingName, floor, imageDataUrl, devices, cables } = opts
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()

  doc.setFontSize(16)
  doc.text(`Denah Jaringan — ${buildingName} · ${floor.name}`, 12, 14)
  doc.setFontSize(9)
  doc.setTextColor(100)
  doc.text(`Ukuran ${floor.width_m} × ${floor.height_m} m  ·  Dicetak ${today()}`, 12, 20)
  doc.setTextColor(0)

  // gambar denah (dipertahankan rasionya)
  const legendW = 55
  const maxW = pageW - 24 - legendW - 6
  const maxH = pageH - 34
  const ratio = Number(floor.width_m) / Number(floor.height_m)
  let w = maxW
  let h = w / ratio
  if (h > maxH) {
    h = maxH
    w = h * ratio
  }
  doc.addImage(imageDataUrl, 'PNG', 12, 25, w, h, undefined, 'FAST')
  doc.setDrawColor(200)
  doc.rect(12, 25, w, h)

  // legenda
  let y = 28
  const lx = pageW - legendW - 8
  doc.setFontSize(10)
  doc.text('Legenda perangkat', lx, y)
  y += 5
  doc.setFontSize(8)
  const types = [...new Set(devices.map((d) => d.type))]
  types.forEach((t) => {
    doc.setFillColor(...hexToRgb(DEVICE_TYPE_COLOR[t]))
    doc.circle(lx + 2, y - 1, 1.6, 'F')
    doc.text(`${DEVICE_TYPE_LABEL[t]} (${devices.filter((d) => d.type === t).length})`, lx + 6, y)
    y += 5
  })
  y += 3
  doc.setFontSize(10)
  doc.text('Legenda kabel', lx, y)
  y += 5
  doc.setFontSize(8)
  const ctypes = [...new Set(cables.map((c) => c.cable_type))]
  ctypes.forEach((t) => {
    const total = cables.filter((c) => c.cable_type === t).reduce((s, c) => s + Number(c.length_m ?? 0), 0)
    doc.setDrawColor(...hexToRgb(CABLE_COLOR[t]))
    doc.setLineWidth(0.8)
    doc.line(lx, y - 1, lx + 4, y - 1)
    doc.text(`${t} — ${total.toFixed(1)} m`, lx + 6, y)
    y += 5
  })
  doc.setLineWidth(0.2)
  doc.setDrawColor(0)

  // halaman 2: daftar perangkat & kabel
  doc.addPage()
  doc.setFontSize(13)
  doc.text(`Daftar perangkat — ${floor.name}`, 12, 14)
  autoTable(doc, {
    startY: 18,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [15, 118, 110] },
    head: [['Nama', 'Tipe', 'Merek/Model', 'MAC', 'IP', 'Ruangan', 'Status', 'Channel']],
    body: devices.map((d) => [
      d.name,
      DEVICE_TYPE_LABEL[d.type],
      [d.brand, d.model].filter(Boolean).join(' '),
      d.mac_address ?? '',
      d.ip_address ? String(d.ip_address) : '',
      d.rooms?.name ?? '',
      STATUS_LABEL[d.status],
      d.ap_radios.map((r) => `${r.band}: ${r.channel}`).join(', '),
    ]),
  })
  const afterY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10
  doc.setFontSize(13)
  doc.text('Daftar kabel', 12, afterY)
  const name = (id: string | null) => devices.find((d) => d.id === id)?.name ?? '-'
  autoTable(doc, {
    startY: afterY + 4,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [15, 118, 110] },
    head: [['Label', 'Jenis', 'Dari', 'Port', 'Ke', 'Port', 'Panjang (m)']],
    body: cables.map((c) => [c.label ?? '', c.cable_type, name(c.from_device_id), c.from_port ?? '', name(c.to_device_id), c.to_port ?? '', c.length_m ?? '']),
  })
  doc.save(`denah-${slug(buildingName)}-${slug(floor.name)}.pdf`)
}

// ---------------- Laporan channel ----------------
export function exportChannelPdf(opts: {
  title: string
  devices: DeviceWithRelations[]
  conflicts: ChannelConflict[]
  thresholdM: number
}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  doc.setFontSize(16)
  doc.text(`Laporan Channel Wi-Fi — ${opts.title}`, 12, 14)
  doc.setFontSize(9)
  doc.setTextColor(100)
  doc.text(`Dicetak ${today()}  ·  Ambang bentrok ${opts.thresholdM} m  ·  ${opts.conflicts.length} bentrok terdeteksi`, 12, 20)
  doc.setTextColor(0)
  const aps = opts.devices.filter((d) => d.type === 'access_point')
  autoTable(doc, {
    startY: 25,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [15, 118, 110] },
    head: [['AP', 'Lokasi', 'Status', '2.4 GHz', '5 GHz', '6 GHz', 'SSID']],
    body: aps.map((d) => {
      const band = (b: string) =>
        d.ap_radios
          .filter((r) => r.band === b)
          .map((r) => `CH ${r.channel} / ${r.channel_width} MHz${r.tx_power_dbm != null ? ` / ${r.tx_power_dbm} dBm` : ''}`)
          .join('\n') || '-'
      return [
        d.name,
        [d.floors?.buildings?.name, d.floors?.name, d.rooms?.name].filter(Boolean).join(' · '),
        STATUS_LABEL[d.status],
        band('2.4GHz'),
        band('5GHz'),
        band('6GHz'),
        [...new Set(d.ap_radios.flatMap((r) => r.ssid_list))].join(', '),
      ]
    }),
  })
  if (opts.conflicts.length) {
    const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10
    doc.setFontSize(13)
    doc.text('Bentrok channel', 12, y)
    autoTable(doc, {
      startY: y + 4,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [220, 38, 38] },
      head: [['AP A', 'AP B', 'Band', 'Channel', 'Jarak (m)', 'Jenis']],
      body: opts.conflicts.map((c) => [
        c.a.deviceName,
        c.b.deviceName,
        c.a.band,
        `${c.a.channel}/${c.a.width} ↔ ${c.b.channel}/${c.b.width}`,
        c.distanceM,
        c.sameChannel ? 'Channel sama' : 'Tumpang tindih',
      ]),
    })
  }
  doc.save(`laporan-channel-${slug(opts.title)}.pdf`)
}

// ---------------- Inventaris ----------------
export const INVENTORY_COLUMNS = [
  'name', 'type', 'status', 'brand', 'model', 'serial_number', 'mac_address', 'ip_address', 'firmware',
  'mount', 'install_date', 'building', 'floor', 'room', 'channel_24', 'channel_5', 'channel_6', 'notes',
] as const

export type InventoryRow = Record<(typeof INVENTORY_COLUMNS)[number], string>

export function inventoryRows(devices: DeviceWithRelations[]): InventoryRow[] {
  const ch = (d: DeviceWithRelations, b: string) => d.ap_radios.filter((r) => r.band === b).map((r) => r.channel).join('/')
  return devices.map((d) => ({
    name: d.name,
    type: d.type,
    status: d.status,
    brand: d.brand ?? '',
    model: d.model ?? '',
    serial_number: d.serial_number ?? '',
    mac_address: d.mac_address ?? '',
    ip_address: d.ip_address ? String(d.ip_address) : '',
    firmware: d.firmware ?? '',
    mount: d.mount ?? '',
    install_date: d.install_date ?? '',
    building: d.floors?.buildings?.name ?? '',
    floor: d.floors?.name ?? '',
    room: d.rooms?.name ?? '',
    channel_24: ch(d, '2.4GHz'),
    channel_5: ch(d, '5GHz'),
    channel_6: ch(d, '6GHz'),
    notes: d.notes ?? '',
  }))
}

export function exportInventoryCsv(devices: DeviceWithRelations[]) {
  const csv = Papa.unparse(inventoryRows(devices), { columns: [...INVENTORY_COLUMNS] })
  downloadBlob(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), `inventaris-perangkat-${new Date().toISOString().slice(0, 10)}.csv`)
}

export async function exportInventoryXlsx(devices: DeviceWithRelations[]) {
  const rows = inventoryRows(devices)
  const data: Row[] = [
    INVENTORY_COLUMNS.map((c) => ({ value: c, fontWeight: 'bold' as const })),
    ...rows.map((r) => INVENTORY_COLUMNS.map((c) => r[c])),
  ]
  const blob = await writeXlsxFile(data).toBlob()
  downloadBlob(blob, `inventaris-perangkat-${new Date().toISOString().slice(0, 10)}.xlsx`)
}

export function downloadImportTemplate() {
  const sample = [
    {
      name: 'AP-L1-01', type: 'access_point', status: 'active', brand: 'Ubiquiti', model: 'U6 Pro', serial_number: 'SN123',
      mac_address: 'AA:BB:CC:DD:EE:01', ip_address: '10.10.1.50', firmware: '6.6.55', mount: 'ceiling', install_date: '2026-01-15',
      building: 'Gedung A — Rektorat', floor: 'Lantai 1', room: '', channel_24: '6', channel_5: '44', channel_6: '', notes: '',
    },
  ]
  const csv = Papa.unparse(sample, { columns: [...INVENTORY_COLUMNS] })
  downloadBlob(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), 'template-import-perangkat.csv')
}

export const LABELS_FOR_IMPORT = { DEVICE_TYPE_LABEL, STATUS_LABEL, MOUNT_LABEL }
