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

// ---------------- Estimasi biaya (BOM) ----------------
export interface BomExportMeta {
  scope: string
  slackPct: number
  taxPct: number
}

export async function exportBomXlsx(bom: import('./bom').BomResult, meta: BomExportMeta) {
  const { CATEGORY_LABEL } = await import('./bom')
  const money = '#,##0'
  const head = ['No', 'Kategori', 'Item', 'Keterangan', 'Jumlah', 'Satuan', 'Harga satuan (Rp)', 'Subtotal (Rp)']
  const data: Row[] = [
    [{ value: `Estimasi Biaya — ${meta.scope}`, fontWeight: 'bold', fontSize: 14 }],
    [`Dibuat ${today()} · cadangan kabel/konektor ${meta.slackPct}%`],
    [],
    head.map((h) => ({ value: h, fontWeight: 'bold' as const, backgroundColor: '#E2E8F0' })),
  ]
  const first = data.length + 1
  bom.lines.forEach((l, i) => {
    const r = data.length + 1
    data.push([
      i + 1,
      CATEGORY_LABEL[l.category],
      l.label,
      l.detail ?? '',
      l.qty,
      l.unit,
      l.unitPrice != null ? { value: l.unitPrice, format: money } : { value: 'belum ada harga', textColor: '#B91C1C' },
      { type: 'Formula', value: `IF(ISNUMBER(G${r}),E${r}*G${r},0)`, format: money },
    ])
  })
  const last = data.length
  const sub = last + 2
  data.push([])
  data.push([null, null, null, null, null, null, { value: 'Subtotal', fontWeight: 'bold' }, { type: 'Formula', value: `SUM(H${first}:H${last})`, format: money, fontWeight: 'bold' }])
  data.push([null, null, null, null, null, null, `PPN ${meta.taxPct}%`, { type: 'Formula', value: `ROUND(H${sub}*${meta.taxPct}/100,0)`, format: money }])
  data.push([null, null, null, null, null, null, { value: 'Total', fontWeight: 'bold' }, { type: 'Formula', value: `H${sub}+H${sub + 1}`, format: money, fontWeight: 'bold' }])
  if (bom.missingPrice) data.push([], [{ value: `${bom.missingPrice} item belum punya harga — subtotalnya dihitung 0.`, textColor: '#B91C1C' }])
  if (bom.missingLength) data.push([{ value: `${bom.missingLength} jalur kabel belum punya panjang dan tidak ikut terhitung.`, textColor: '#B91C1C' }])

  const blob = await writeXlsxFile(data, {
    columns: [{ width: 5 }, { width: 18 }, { width: 34 }, { width: 40 }, { width: 9 }, { width: 8 }, { width: 18 }, { width: 18 }],
    sheet: 'BOM',
  }).toBlob()
  downloadBlob(blob, `estimasi-biaya-${slug(meta.scope)}-${new Date().toISOString().slice(0, 10)}.xlsx`)
}

export async function exportBomPdf(bom: import('./bom').BomResult, meta: BomExportMeta & { orgName?: string }) {
  const { CATEGORY_LABEL, formatNum } = await import('./bom')
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  doc.setFontSize(15)
  doc.text('Estimasi Biaya / Bill of Materials', 14, 16)
  doc.setFontSize(9)
  doc.setTextColor(90)
  doc.text(`${meta.orgName ? meta.orgName + ' - ' : ''}${meta.scope}  -  ${today()}  -  cadangan kabel/konektor ${meta.slackPct}%`, 14, 22)
  doc.setTextColor(0)
  const rp = (n: number) => `Rp ${formatNum(n)}`
  autoTable(doc, {
    startY: 27,
    head: [['No', 'Item', 'Jumlah', 'Harga satuan', 'Subtotal']],
    body: bom.lines.map((l, i) => [
      String(i + 1),
      `${l.label}\n${CATEGORY_LABEL[l.category]}${l.detail && l.detail !== l.label ? ' - ' + l.detail : ''}`,
      `${formatNum(l.qty)} ${l.unit}`,
      l.unitPrice != null ? rp(l.unitPrice) : 'belum ada',
      rp(l.subtotal),
    ]),
    foot: [
      ['', '', '', 'Subtotal', rp(bom.subtotal)],
      ['', '', '', `PPN ${meta.taxPct}%`, rp(bom.tax)],
      ['', '', '', 'Total', rp(bom.total)],
    ],
    styles: { fontSize: 8, cellPadding: 1.8, valign: 'middle' },
    headStyles: { fillColor: [15, 118, 110] },
    footStyles: { fillColor: [241, 245, 249], textColor: 20, fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 9 }, 2: { cellWidth: 24, halign: 'right' }, 3: { cellWidth: 30, halign: 'right' }, 4: { cellWidth: 32, halign: 'right' } },
    didParseCell: (h) => {
      if (h.section !== 'body' && h.column.index >= 2) h.cell.styles.halign = 'right'
      if (h.section === 'body' && h.column.index === 3 && h.cell.raw === 'belum ada') h.cell.styles.textColor = [185, 28, 28]
    },
  })
  const notes: string[] = []
  if (bom.missingPrice) notes.push(`${bom.missingPrice} item belum punya harga (subtotal dihitung 0).`)
  if (bom.missingLength) notes.push(`${bom.missingLength} jalur kabel belum punya panjang dan tidak ikut terhitung.`)
  notes.push('Harga mengikuti daftar harga organisasi di NetPlant; bukan penawaran resmi vendor.')
  const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6
  doc.setFontSize(8)
  doc.setTextColor(90)
  notes.forEach((n, i) => doc.text(`* ${n}`, 14, y + i * 4.2))
  doc.save(`estimasi-biaya-${slug(meta.scope)}-${new Date().toISOString().slice(0, 10)}.pdf`)
}

// ---------------- Laporan kondisi perangkat ----------------
export interface DeviceReportMeta {
  orgName?: string
  scope: string
  periodLabel: string
}

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '')
const pctText = (p: number | null) => (p == null ? '-' : `${p.toLocaleString('id-ID')}%`)

export async function exportDeviceReportPdf(r: import('./deviceReport').DeviceReport, meta: DeviceReportMeta) {
  const { formatDuration } = await import('./deviceReport')
  const { KIND_LABEL } = await import('./maintenance')
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const teal: [number, number, number] = [15, 118, 110]
  let y = 16
  doc.setFontSize(16)
  doc.text('Laporan Kondisi Perangkat', 14, y)
  doc.setFontSize(9)
  doc.setTextColor(90)
  doc.text(`${meta.orgName ? meta.orgName + ' - ' : ''}${meta.scope}  -  Periode ${meta.periodLabel}  -  Dibuat ${today()}`, 14, (y += 6))
  doc.setTextColor(0)
  const after = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY
  const section = (title: string) => {
    if (y > 250) { doc.addPage(); y = 16 }
    doc.setFontSize(11)
    doc.setTextColor(...teal)
    doc.text(title, 14, (y += 9))
    doc.setTextColor(0)
    y += 2
  }
  const table = (head: string[], body: (string | number)[][], opts: Record<string, unknown> = {}) => {
    autoTable(doc, { startY: y, head: [head], body: body.map((row) => row.map(String)), styles: { fontSize: 8, cellPadding: 1.6 }, headStyles: { fillColor: teal }, margin: { left: 14, right: 14 }, ...opts })
    y = after()
  }

  const t = r.totals
  section('Ringkasan')
  table(['Total', 'Aktif', 'Maintenance', 'Rusak', 'Nonaktif', 'Dipantau', 'Online / Offline kini', 'Uptime rata-rata', 'Waktu mati', 'Putus'], [[
    t.devices, t.byStatus.active ?? 0, t.byStatus.maintenance ?? 0, t.byStatus.broken ?? 0, t.byStatus.inactive ?? 0,
    t.monitored, t.monitored ? `${t.onlineNow} / ${t.offlineNow}` : '-', pctText(t.avgUptime), t.monitored ? formatDuration(t.downMinutes) : '-', t.monitored ? t.drops : '-',
  ]], { styles: { fontSize: 8, cellPadding: 1.6, halign: 'center' } })
  if (!t.monitored) {
    doc.setFontSize(8); doc.setTextColor(150, 90, 0)
    doc.text('Belum ada perangkat yang dipantau: uptime & status online belum tersedia (pasang agen pemantau di Pengaturan).', 14, (y += 5))
    doc.setTextColor(0)
  }

  section('Per gedung')
  table(['Gedung', 'Total', 'Aktif', 'Rusak', 'Maint.', 'Nonaktif', 'Dipantau', 'Offline kini', 'Uptime'],
    r.buildings.map((b) => [b.building, b.total, b.active, b.broken, b.maintenance, b.inactive, b.monitored, b.monitored ? b.offlineNow : '-', pctText(b.avgUptime)]))

  section(`Perangkat bermasalah (${r.problems.length})`)
  if (r.problems.length)
    table(['Perangkat', 'Lokasi', 'Status', 'Kondisi kini', 'Uptime', 'Putus', 'Waktu mati'],
      r.problems.map((p) => [p.name, p.location, STATUS_LABEL[p.status as keyof typeof STATUS_LABEL] ?? p.status, p.onlineNow == null ? '-' : p.onlineNow ? 'Online' : `Offline${p.lastSeen ? ` sejak ${fmtDate(p.lastSeen)}` : ''}`, pctText(p.pct), p.drops, formatDuration(p.downMinutes)]))
  else { doc.setFontSize(9); doc.text('Tidak ada perangkat bermasalah pada periode ini.', 14, (y += 5)) }

  section('Perawatan dalam periode')
  table(['Jumlah pekerjaan', 'Biaya', 'Total downtime', 'Per jenis'], [[
    r.maintenance.count, `Rp ${r.maintenance.cost.toLocaleString('id-ID')}`, formatDuration(r.maintenance.downtimeMinutes),
    Object.entries(r.maintenance.byKind).map(([k, n]) => `${KIND_LABEL[k as keyof typeof KIND_LABEL] ?? k}: ${n}`).join(', ') || '-',
  ]])

  section(`Pengingat garansi, EoL & jadwal (${r.reminders.length})`)
  if (r.reminders.length) table(['Perangkat', 'Jenis', 'Tanggal', 'Keterangan'], r.reminders.map((x) => [x.deviceName, x.kind === 'garansi' ? 'Garansi' : x.kind === 'eol' ? 'EoL' : 'Jadwal', fmtDate(x.date), x.text]))
  else { doc.setFontSize(9); doc.text('Tidak ada pengingat.', 14, (y += 5)) }
  if (r.dataIssues) { doc.setFontSize(8); doc.setTextColor(120); doc.text(`${r.dataIssues} perangkat datanya perlu dirapikan (lihat Dashboard).`, 14, (y += 6)); doc.setTextColor(0) }

  doc.addPage()
  y = 10
  section(`Lampiran: daftar perangkat (${r.devices.length})`)
  table(['Perangkat', 'Tipe', 'Lokasi', 'Model', 'Status', 'Uptime', 'Putus', 'Perawatan', 'Umur'],
    r.devices.map((d) => [d.name, DEVICE_TYPE_LABEL[d.type as keyof typeof DEVICE_TYPE_LABEL] ?? d.type, d.location, d.model || '-', STATUS_LABEL[d.status as keyof typeof STATUS_LABEL] ?? d.status, pctText(d.pct), d.monitored ? d.drops : '-', d.maintCount || '-', d.ageYears == null ? '-' : `${d.ageYears} th`]),
    { styles: { fontSize: 7, cellPadding: 1.2 } })

  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setFontSize(7); doc.setTextColor(140)
    doc.text(`NetPlant - Laporan Kondisi Perangkat - halaman ${i}/${pages}`, W - 14, 290, { align: 'right' })
  }
  doc.save(`laporan-kondisi-${slug(meta.scope)}-${new Date().toISOString().slice(0, 10)}.pdf`)
}

export async function exportDeviceReportXlsx(r: import('./deviceReport').DeviceReport, meta: DeviceReportMeta) {
  const bold = (v: string) => ({ value: v, fontWeight: 'bold' as const, backgroundColor: '#E2E8F0' })
  const t = r.totals
  const ringkasan: Row[] = [
    [{ value: 'Laporan Kondisi Perangkat', fontWeight: 'bold', fontSize: 14 }],
    [`${meta.orgName ?? ''} · ${meta.scope} · Periode ${meta.periodLabel} · Dibuat ${today()}`],
    [],
    ['Total perangkat', t.devices], ['Aktif', t.byStatus.active ?? 0], ['Maintenance', t.byStatus.maintenance ?? 0], ['Rusak', t.byStatus.broken ?? 0], ['Nonaktif', t.byStatus.inactive ?? 0],
    ['Dipantau', t.monitored], ['Online saat ini', t.onlineNow], ['Offline saat ini', t.offlineNow],
    ['Uptime rata-rata (%)', t.avgUptime ?? '-'], ['Total waktu mati (menit)', t.downMinutes], ['Jumlah putus', t.drops],
    [], ['Pekerjaan perawatan', r.maintenance.count], ['Biaya perawatan (Rp)', { value: r.maintenance.cost, format: '#,##0' }], ['Downtime perawatan (menit)', r.maintenance.downtimeMinutes],
  ]
  const gedung: Row[] = [['Gedung', 'Total', 'Aktif', 'Rusak', 'Maintenance', 'Nonaktif', 'Dipantau', 'Offline kini', 'Uptime (%)'].map(bold),
    ...r.buildings.map((b) => [b.building, b.total, b.active, b.broken, b.maintenance, b.inactive, b.monitored, b.offlineNow, b.avgUptime ?? '-'] as Row)]
  const perangkat: Row[] = [['Perangkat', 'Tipe', 'Lokasi', 'Model', 'Status', 'Dipantau', 'Kondisi kini', 'Terakhir terlihat', 'Uptime (%)', 'Putus', 'Waktu mati (menit)', 'Perawatan', 'Biaya perawatan', 'Umur (th)', 'Catatan data'].map(bold),
    ...r.devices.map((d) => [d.name, DEVICE_TYPE_LABEL[d.type as keyof typeof DEVICE_TYPE_LABEL] ?? d.type, d.location, d.model, STATUS_LABEL[d.status as keyof typeof STATUS_LABEL] ?? d.status,
      d.monitored ? 'Ya' : 'Tidak', d.onlineNow == null ? '' : d.onlineNow ? 'Online' : 'Offline', fmtDate(d.lastSeen), d.pct ?? '', d.monitored ? d.drops : '', d.monitored ? d.downMinutes : '',
      d.maintCount, { value: d.maintCost, format: '#,##0' }, d.ageYears ?? '', d.issues.join('; ')] as Row)]
  const pengingat: Row[] = [['Perangkat', 'Jenis', 'Tanggal', 'Keterangan'].map(bold), ...r.reminders.map((x) => [x.deviceName, x.kind, x.date, x.text] as Row)]
  const blob = await writeXlsxFile([
    { sheet: 'Ringkasan', data: ringkasan, columns: [{ width: 30 }, { width: 18 }] },
    { sheet: 'Per gedung', data: gedung, columns: [{ width: 28 }, ...Array(8).fill({ width: 11 })] },
    { sheet: 'Perangkat', data: perangkat, columns: [{ width: 22 }, { width: 13 }, { width: 28 }, { width: 26 }, { width: 12 }, { width: 9 }, { width: 11 }, { width: 14 }, { width: 10 }, { width: 7 }, { width: 12 }, { width: 10 }, { width: 14 }, { width: 9 }, { width: 50 }] },
    { sheet: 'Pengingat', data: pengingat, columns: [{ width: 22 }, { width: 10 }, { width: 12 }, { width: 50 }] },
  ]).toBlob()
  downloadBlob(blob, `laporan-kondisi-${slug(meta.scope)}-${new Date().toISOString().slice(0, 10)}.xlsx`)
}

// ---------------- Laporan kapasitas jaringan ----------------
const LEVEL_TEXT: Record<string, string> = { ok: 'Aman', warn: 'Waspada', full: 'Penuh', unknown: '-' }
const pct0 = (r: number | null) => (r == null ? '-' : `${Math.round(r * 100)}%`)

export async function exportCapacityPdf(r: import('./capacityReport').CapacityReport, meta: { orgName?: string; scope: string }) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const teal: [number, number, number] = [15, 118, 110]
  let y = 16
  doc.setFontSize(16)
  doc.text('Laporan Kapasitas Jaringan', 14, y)
  doc.setFontSize(9)
  doc.setTextColor(90)
  doc.text(`${meta.orgName ? meta.orgName + ' - ' : ''}${meta.scope}  -  Dibuat ${today()}`, 14, (y += 6))
  doc.setTextColor(0)
  const after = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY
  const section = (title: string) => {
    if (y > 250) { doc.addPage(); y = 16 }
    doc.setFontSize(11); doc.setTextColor(...teal); doc.text(title, 14, (y += 9)); doc.setTextColor(0); y += 2
  }
  const levelColor = (txt: string): [number, number, number] | null => (txt === 'Penuh' ? [185, 28, 28] : txt === 'Waspada' ? [180, 83, 9] : null)
  const table = (head: string[], body: (string | number)[][], levelCols: number[] = []) => {
    autoTable(doc, {
      startY: y, head: [head], body: body.map((row) => row.map(String)), styles: { fontSize: 8, cellPadding: 1.6 }, headStyles: { fillColor: teal }, margin: { left: 14, right: 14 },
      didParseCell: (h) => {
        if (h.section === 'body' && levelCols.includes(h.column.index)) {
          const c = levelColor(String(h.cell.raw))
          if (c) { h.cell.styles.textColor = c; h.cell.styles.fontStyle = 'bold' }
        }
      },
    })
    y = after()
  }
  const s = r.summary
  section('Ringkasan')
  table(['Switch/router', 'Port bebas', 'Port penuh', 'Port waspada', 'PoE penuh', 'PoE waspada', 'VLAN penuh/waspada', 'Lantai bentrok'],
    [[s.switches, s.freePorts, s.portsFull, s.portsWarn, s.poeOver, s.poeWarn, `${s.vlansFull} / ${s.vlansWarn}`, s.floorsWithConflicts]])

  section(`Rekomendasi (${r.recommendations.length})`)
  if (r.recommendations.length) table(['Prioritas', 'Tindakan'], r.recommendations.map((x) => [x.level === 'full' ? 'Penuh' : 'Waspada', x.text]), [0])
  else { doc.setFontSize(9); doc.text('Kapasitas aman, tidak ada tindakan mendesak.', 14, (y += 5)) }

  section('Port & PoE per switch/router')
  table(['Perangkat', 'Lokasi', 'Port (pakai/total)', 'Port', 'Status', 'PoE (W)', 'PoE', 'Status'],
    r.switches.map((x) => [x.name + (x.portsEstimated ? ' *' : ''), x.location, `${x.portsUsed}/${x.portsTotal || '?'}`, pct0(x.portRatio), LEVEL_TEXT[x.portLevel], x.poeBudgetW ? `${x.poeUsedW}/${x.poeBudgetW}` : '-', pct0(x.poeRatio), LEVEL_TEXT[x.poeLevel]]), [4, 7])
  if (r.switches.some((x) => x.portsEstimated)) { doc.setFontSize(7); doc.setTextColor(120); doc.text('* port belum dibuat; jumlah dari katalog, terpakai dihitung dari jumlah kabel.', 14, (y += 4)); doc.setTextColor(0) }

  section('IP statis per VLAN')
  if (r.vlans.length) table(['VLAN', 'Nama', 'Subnet', 'Pool statis', 'Terpakai', 'Sisa', '%', 'Status'], r.vlans.map((v) => [v.vlanId, v.name, v.subnet, v.pool, v.used, v.free, pct0(v.ratio), LEVEL_TEXT[v.level]]), [7])
  else { doc.setFontSize(9); doc.text('Belum ada VLAN terdaftar.', 14, (y += 5)) }

  section('Kepadatan AP & bentrok channel per lantai')
  table(['Lantai', 'AP', 'Luas (m2)', 'm2 per AP', 'Bentrok 2.4 GHz', 'Bentrok 5 GHz', 'Channel 2.4 GHz dipakai'],
    r.floors.map((f) => [f.location, f.aps, f.areaM2 ?? '-', f.m2PerAp ?? '-', f.conflicts24, f.conflicts5, Object.entries(f.ch24).map(([c, n]) => `ch${c}: ${n}`).join(', ') || '-']))

  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) { doc.setPage(i); doc.setFontSize(7); doc.setTextColor(140); doc.text(`NetPlant - Laporan Kapasitas Jaringan - halaman ${i}/${pages}`, 196, 290, { align: 'right' }) }
  doc.save(`laporan-kapasitas-${slug(meta.scope)}-${new Date().toISOString().slice(0, 10)}.pdf`)
}

export async function exportCapacityXlsx(r: import('./capacityReport').CapacityReport, meta: { orgName?: string; scope: string }) {
  const bold = (v: string) => ({ value: v, fontWeight: 'bold' as const, backgroundColor: '#E2E8F0' })
  const lv = (l: string) => ({ value: LEVEL_TEXT[l], textColor: l === 'full' ? '#B91C1C' : l === 'warn' ? '#B45309' : undefined })
  const pc = (x: number | null) => (x == null ? '' : { value: x, format: '0%' })
  const rek: Row[] = [[{ value: 'Laporan Kapasitas Jaringan', fontWeight: 'bold', fontSize: 14 }], [`${meta.orgName ?? ''} · ${meta.scope} · Dibuat ${today()}`], [],
    [bold('Prioritas'), bold('Tindakan')], ...r.recommendations.map((x) => [lv(x.level), x.text] as Row)]
  const sw: Row[] = [['Perangkat', 'Tipe', 'Lokasi', 'Model', 'Port total', 'Port terpakai', 'Port bebas', 'Port %', 'Status port', 'Estimasi?', 'PoE budget (W)', 'PoE terpakai (W)', 'PoE %', 'Status PoE'].map(bold),
    ...r.switches.map((x) => [x.name, x.type, x.location, x.model, x.portsTotal, x.portsUsed, x.portsFree, pc(x.portRatio), lv(x.portLevel), x.portsEstimated ? 'Ya' : '', x.poeBudgetW ?? '', x.poeUsedW, pc(x.poeRatio), lv(x.poeLevel)] as Row)]
  const vl: Row[] = [['VLAN', 'Nama', 'Subnet', 'Pool statis', 'Terpakai', 'Sisa', '%', 'Status'].map(bold),
    ...r.vlans.map((v) => [v.vlanId, v.name, v.subnet, v.pool, v.used, v.free, pc(v.ratio), lv(v.level)] as Row)]
  const fl: Row[] = [['Lantai', 'Jumlah AP', 'Luas (m²)', 'm² per AP', 'Bentrok 2.4 GHz', 'Bentrok 5 GHz', 'Channel 2.4 GHz'].map(bold),
    ...r.floors.map((f) => [f.location, f.aps, f.areaM2 ?? '', f.m2PerAp ?? '', f.conflicts24, f.conflicts5, Object.entries(f.ch24).map(([c, n]) => `ch${c}: ${n}`).join(', ')] as Row)]
  const blob = await writeXlsxFile([
    { sheet: 'Rekomendasi', data: rek, columns: [{ width: 12 }, { width: 110 }] },
    { sheet: 'Switch & PoE', data: sw, columns: [{ width: 22 }, { width: 9 }, { width: 28 }, { width: 28 }, ...Array(10).fill({ width: 12 })] },
    { sheet: 'VLAN', data: vl, columns: [{ width: 8 }, { width: 18 }, { width: 18 }, ...Array(5).fill({ width: 11 })] },
    { sheet: 'Lantai', data: fl, columns: [{ width: 30 }, ...Array(5).fill({ width: 13 }), { width: 30 }] },
  ]).toBlob()
  downloadBlob(blob, `laporan-kapasitas-${slug(meta.scope)}-${new Date().toISOString().slice(0, 10)}.xlsx`)
}
