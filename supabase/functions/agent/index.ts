/**
 * NetPlant — Edge Function untuk agen pemantau di jaringan lokal.
 *
 * Autentikasi: header "Authorization: Bearer npa_…" (token agen yang dibuat admin di Pengaturan).
 * Yang disimpan di database hanya hash SHA-256 token.
 *
 *   GET  /agent/devices   → daftar perangkat ber-IP yang dipantau (id, nama, tipe, ip)
 *   POST /agent/report    → { results: [{ device_id, online, rtt_ms? }], scan?: { text, location?, floor_id? } }
 *
 * Fungsi berjalan dengan service role, jadi setiap penulisan dibatasi eksplisit ke organisasi token.
 * File wifiScan.ts adalah salinan src/lib/wifiScan.ts (parser hasil scan WiFi).
 */
import { createClient } from 'npm:@supabase/supabase-js@2'
import { parseScan } from './wifiScan.ts'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const MAX_RESULTS = 5000
const MAX_SCAN_BYTES = 2_000_000
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } })

async function sha256Hex(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function authenticate(req: Request) {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  if (!/^npa_[A-Za-z0-9_-]{20,}$/.test(token)) return null
  const { data } = await admin
    .from('agent_tokens')
    .select('id, organization_id, revoked_at')
    .eq('token_hash', await sha256Hex(token))
    .maybeSingle()
  if (!data || data.revoked_at) return null
  await admin.from('agent_tokens').update({ last_used_at: new Date().toISOString() }).eq('id', data.id)
  return { agentId: data.id as string, orgId: data.organization_id as string }
}

Deno.serve(async (req) => {
  const path = new URL(req.url).pathname.replace(/\/+$/, '')
  const route = path.slice(path.lastIndexOf('/') + 1)

  const auth = await authenticate(req)
  if (!auth) return json(401, { error: 'Token agen tidak valid atau sudah dicabut' })

  try {
    // ---------- daftar perangkat ----------
    if (req.method === 'GET' && route === 'devices') {
      const [{ data: devices, error }, { data: monitor }] = await Promise.all([
        admin.from('devices').select('id, name, type, ip_address, status').eq('organization_id', auth.orgId).not('ip_address', 'is', null).neq('status', 'inactive'),
        admin.from('device_monitor').select('device_id, enabled').eq('organization_id', auth.orgId).eq('enabled', false),
      ])
      if (error) throw error
      const disabled = new Set((monitor ?? []).map((m) => m.device_id))
      return json(200, {
        devices: (devices ?? [])
          .filter((d) => !disabled.has(d.id) && !String(d.ip_address).includes(':')) // IPv4 saja
          .map((d) => ({ id: d.id, name: d.name, type: d.type, ip: String(d.ip_address).replace(/\/32$/, '') })),
      })
    }

    // ---------- laporan hasil ping / scan ----------
    if (req.method === 'POST' && route === 'report') {
      const body = await req.json().catch(() => null)
      if (!body || typeof body !== 'object') return json(400, { error: 'Body harus JSON' })
      const results = Array.isArray(body.results) ? body.results.slice(0, MAX_RESULTS) : []
      const clean = results
        .filter((r: Record<string, unknown>) => typeof r?.device_id === 'string' && UUID_RE.test(r.device_id as string) && typeof r.online === 'boolean')
        .map((r: Record<string, unknown>) => ({
          device_id: r.device_id as string,
          online: r.online as boolean,
          rtt_ms: typeof r.rtt_ms === 'number' && r.rtt_ms >= 0 && r.rtt_ms < 1e6 ? Math.round(r.rtt_ms * 100) / 100 : null,
        }))

      let updated = 0
      if (clean.length) {
        // hanya perangkat milik organisasi token
        const { data: owned, error } = await admin.from('devices').select('id').eq('organization_id', auth.orgId).in('id', clean.map((c: { device_id: string }) => c.device_id))
        if (error) throw error
        const ownedIds = new Set((owned ?? []).map((d) => d.id))
        const now = new Date().toISOString()
        const { data: prev } = await admin.from('device_monitor').select('device_id, last_seen_at').in('device_id', [...ownedIds])
        const lastSeen = new Map((prev ?? []).map((p) => [p.device_id, p.last_seen_at]))
        const rows = clean
          .filter((c: { device_id: string }) => ownedIds.has(c.device_id))
          .map((c: { device_id: string; online: boolean; rtt_ms: number | null }) => ({
            device_id: c.device_id,
            organization_id: auth.orgId,
            online: c.online,
            rtt_ms: c.online ? c.rtt_ms : null,
            last_check_at: now,
            last_seen_at: c.online ? now : lastSeen.get(c.device_id) ?? null,
            agent_id: auth.agentId,
          }))
        if (rows.length) {
          const { error: upErr } = await admin.from('device_monitor').upsert(rows, { onConflict: 'device_id' })
          if (upErr) throw upErr
        }
        updated = rows.length
      }

      // hasil scan WiFi dari agen (opsional)
      let scanId: string | null = null
      let networks = 0
      if (body.scan && typeof body.scan.text === 'string' && body.scan.text.length <= MAX_SCAN_BYTES) {
        const parsed = parseScan(body.scan.text)
        if (parsed.nets.length) {
          let floorId: string | null = null
          if (typeof body.scan.floor_id === 'string' && UUID_RE.test(body.scan.floor_id)) {
            const { data: f } = await admin.from('floors').select('id').eq('id', body.scan.floor_id).eq('organization_id', auth.orgId).maybeSingle()
            floorId = f?.id ?? null
          }
          const { data: scan, error: sErr } = await admin
            .from('wifi_scans')
            .insert({ organization_id: auth.orgId, floor_id: floorId, source: 'agent', location: typeof body.scan.location === 'string' ? body.scan.location.slice(0, 120) : null, notes: `Agen (${parsed.format})` })
            .select('id')
            .single()
          if (sErr) throw sErr
          scanId = scan.id
          const { error: rErr } = await admin.from('wifi_scan_results').insert(
            parsed.nets.map((n) => ({
              organization_id: auth.orgId, scan_id: scan.id, ssid: n.ssid, bssid: n.bssid, band: n.band, channel: n.channel, width: n.width,
              freq_start: n.freqStart, freq_end: n.freqEnd, rssi: n.rssi, security: n.security, standard: n.standard,
            })),
          )
          if (rErr) throw rErr
          networks = parsed.nets.length
        }
      }
      return json(200, { updated, ignored: results.length - updated, scan_id: scanId, networks })
    }

    return json(404, { error: 'Rute tidak dikenal. Gunakan GET /devices atau POST /report' })
  } catch (err) {
    console.error(err)
    return json(500, { error: 'Kesalahan server' })
  }
})
