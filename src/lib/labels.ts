/**
 * Label QR untuk perangkat & kabel. QR berisi tautan ke NetPlant sehingga teknisi cukup
 * memindai label dengan kamera HP untuk membuka data perangkat/kabel (login tetap diperlukan).
 * Teks memakai font standar PDF (WinAnsi) — hindari karakter di luar Latin-1 seperti panah unicode.
 */
import { jsPDF } from 'jspdf'
import QRCode from 'qrcode'
import type { Cable, DeviceWithRelations } from '@/features/api'
import { DEVICE_TYPE_LABEL } from './constants'

export type LabelSize = 'small' | 'medium' | 'large'
export const LABEL_SIZES: Record<LabelSize, { label: string; w: number; h: number }> = {
  small: { label: 'Kecil 38 × 21 mm', w: 38, h: 21 },
  medium: { label: 'Sedang 50 × 30 mm', w: 50, h: 30 },
  large: { label: 'Besar 70 × 37 mm', w: 70, h: 37 },
}

export type LabelItem = { qr: string; title: string; lines: string[] }

const PAGE = { w: 210, h: 297, margin: 8, gap: 2 }

/** Jumlah kolom & baris label per halaman A4 */
export function labelGrid(size: LabelSize) {
  const { w, h } = LABEL_SIZES[size]
  const cols = Math.floor((PAGE.w - 2 * PAGE.margin + PAGE.gap) / (w + PAGE.gap))
  const rows = Math.floor((PAGE.h - 2 * PAGE.margin + PAGE.gap) / (h + PAGE.gap))
  return { cols, rows, perPage: cols * rows }
}

/** URL aplikasi (ikut base path GitHub Pages) */
export function appUrl(path: string, origin = typeof window !== 'undefined' ? window.location.origin : '', base = import.meta.env.BASE_URL ?? '/') {
  return `${origin}${base.replace(/\/$/, '')}${path}`
}

export const deviceUrl = (id: string) => appUrl(`/inventory?device=${id}`)
export const cableUrl = (c: Pick<Cable, 'id' | 'floor_id'>) => appUrl(`/floors/${c.floor_id}?cable=${c.id}`)

export function deviceLabel(d: DeviceWithRelations): LabelItem {
  const model = [d.brand, d.model].filter(Boolean).join(' ')
  const loc = [d.floors?.buildings?.name, d.floors?.name, d.rooms?.name].filter(Boolean).join(' · ')
  // IP & MAC di baris terpisah agar tidak terpotong di tengah alamat
  return {
    qr: deviceUrl(d.id),
    title: d.name,
    lines: [[DEVICE_TYPE_LABEL[d.type], model].filter(Boolean).join(' · '), d.ip_address ? String(d.ip_address) : '', d.mac_address ?? '', loc].filter(Boolean),
  }
}

export function cableLabel(c: Cable, deviceName: (id: string | null) => string): LabelItem {
  const end = (id: string | null, port: string | null) => (id ? `${deviceName(id)}${port ? `:${port}` : ''}` : '?')
  return {
    qr: cableUrl(c),
    title: c.label || 'Kabel',
    lines: [`Dari: ${end(c.from_device_id, c.from_port)}`, `Ke: ${end(c.to_device_id, c.to_port)}`, `${c.cable_type}${c.length_m != null ? ` · ${c.length_m} m` : ''}`],
  }
}

/** Buat PDF lembar label A4 (garis potong tipis di tiap label). */
export async function buildLabelsPdf(items: LabelItem[], size: LabelSize): Promise<jsPDF> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const { w, h } = LABEL_SIZES[size]
  const { cols, perPage } = labelGrid(size)
  const pad = size === 'small' ? 1.5 : 2.5
  const qrSize = Math.min(h - 2 * pad, w * 0.42) // sisakan ruang teks cukup untuk MAC address
  const titleSize = size === 'small' ? 7 : size === 'medium' ? 9 : 11
  const lineSize = size === 'small' ? 5 : size === 'medium' ? 6 : 7.5
  const qrs = await Promise.all(items.map((it) => QRCode.toDataURL(it.qr, { margin: 0, errorCorrectionLevel: 'M', width: 300 })))

  items.forEach((it, i) => {
    if (i > 0 && i % perPage === 0) doc.addPage()
    const idx = i % perPage
    const x = PAGE.margin + (idx % cols) * (w + PAGE.gap)
    const y = PAGE.margin + Math.floor(idx / cols) * (h + PAGE.gap)
    doc.setDrawColor(200)
    doc.setLineDashPattern([0.8, 0.8], 0)
    doc.rect(x, y, w, h)
    doc.setLineDashPattern([], 0)
    doc.addImage(qrs[i], 'PNG', x + pad, y + pad, qrSize, qrSize)

    const tx = x + pad * 2 + qrSize
    const tw = w - (tx - x) - pad
    let ty = y + pad + titleSize * 0.35
    doc.setTextColor(15, 23, 42)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(titleSize)
    const title = doc.splitTextToSize(it.title, tw).slice(0, 2) as string[]
    doc.text(title, tx, ty)
    ty += title.length * titleSize * 0.4 + 0.8
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(lineSize)
    doc.setTextColor(71, 85, 105)
    const maxY = y + h - pad
    for (const line of it.lines) {
      for (const part of doc.splitTextToSize(line, tw) as string[]) {
        if (ty > maxY) break
        doc.text(part, tx, ty)
        ty += lineSize * 0.42
      }
    }
  })
  return doc
}
