// Tes asap (smoke test) NetPlant di situs produksi dengan Supabase sungguhan.
// Login memakai akun uji (sebaiknya peran Viewer: hanya membaca, tidak mengubah data),
// lalu membuka setiap halaman lewat menu (navigasi di dalam aplikasi) dan lewat URL langsung.
// Gagal bila muncul layar error, layar kosong, atau error JavaScript.
//
//   E2E_EMAIL=... E2E_PASSWORD=... BASE_URL=https://pustik-it.github.io/net-plant/ node e2e/smoke.mjs
//
// Mode PREVIEW=1 dipakai untuk menguji skrip ini terhadap pratinjau lokal (tanpa login).
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const BASE = (process.env.BASE_URL || 'https://pustik-it.github.io/net-plant/').replace(/\/?$/, '/')
const PREVIEW = process.env.PREVIEW === '1'
const OUT = process.env.OUT_DIR || 'e2e-results'
mkdirSync(OUT, { recursive: true })

const PAGES = [
  { menu: 'Dashboard', path: '', expect: /Halo,/ },
  { menu: 'Gedung & Denah', path: 'buildings', expect: /Gedung & Denah/ },
  { menu: 'Inventaris', path: 'inventory', expect: /Inventaris Perangkat/ },
  { menu: 'Topologi', path: 'topology', expect: /Topologi Jaringan/ },
  { menu: 'Channel Planner', path: 'channels', expect: /Channel Planner/ },
  { menu: 'WiFi Analyzer', path: 'analyzer', expect: /WiFi Analyzer/ },
  { menu: 'IP & VLAN', path: 'ipam', expect: /IP, VLAN & SSID/ },
  { menu: 'Laporan', path: 'reports', expect: /Laporan Kondisi Perangkat/ },
  { menu: 'Estimasi Biaya', path: 'cost', expect: /Estimasi Biaya/ },
  { menu: 'Katalog Perangkat', path: 'models', expect: /Katalog Perangkat/ },
  { menu: 'Pengaturan', path: 'settings', expect: /Pengaturan/ },
]
const ERROR_SCREENS = /Halaman ini mengalami kesalahan|Versi aplikasi baru tersedia/

const url = (path) => (PREVIEW ? `${BASE}?path=/${path}` : BASE + path)
// Abaikan gangguan yang bukan kesalahan aplikasi
const IGNORE = /favicon|ERR_TUNNEL|ERR_INTERNET_DISCONNECTED|net::ERR_ABORTED|Download the React DevTools/i

const failures = []
// Di CI (repo publik) screenshot TIDAK disimpan karena bisa memuat data organisasi.
const SHOTS = process.env.SCREENSHOTS !== '0'
const fail = async (page, step, msg) => {
  const file = `${OUT}/${String(failures.length + 1).padStart(2, '0')}-${step.replace(/[^a-z0-9]+/gi, '-')}.png`
  if (SHOTS) await page.screenshot({ path: file, fullPage: true }).catch(() => {})
  failures.push(`${step}: ${msg}${SHOTS ? ` (screenshot: ${file})` : ''}`)
  console.log(`  ✗ ${step}: ${msg}`)
}

async function check(page, step, errors, expect) {
  // tunggu data termuat (spinner hilang) maksimal 15 detik
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
  await page.waitForTimeout(800)
  const body = await page.locator('body').innerText().catch(() => '')
  if (ERROR_SCREENS.test(body)) {
    const detail = await page.locator('pre').first().innerText().catch(() => '')
    return fail(page, step, `layar error: ${detail || body.match(ERROR_SCREENS)[0]}`)
  }
  if (body.trim().length < 20) return fail(page, step, 'layar kosong')
  if (expect && !expect.test(body)) return fail(page, step, `teks ${expect} tidak ditemukan`)
  if (errors.length) return fail(page, step, `error JavaScript: ${errors.splice(0).join(' | ').slice(0, 400)}`)
  console.log(`  ✓ ${step}`)
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
const page = await browser.newPage({ viewport: { width: 1366, height: 860 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && !IGNORE.test(m.text()) && !/^Failed to load resource/.test(m.text()) && errors.push(m.text()))
page.on('response', (r) => {
  const u = r.url()
  if (r.status() >= 400 && u.startsWith(new URL(BASE).origin) && /\.(js|css|mjs)(\?|$)/.test(u) && !IGNORE.test(u)) errors.push(`HTTP ${r.status()} ${u}`)
})

try {
  if (!PREVIEW) {
    console.log(`Login ke ${BASE}`)
    await page.goto(BASE + 'login')
    await page.locator('input[type=email]').fill(process.env.E2E_EMAIL ?? '')
    await page.locator('input[type=password]').fill(process.env.E2E_PASSWORD ?? '')
    await page.locator('form button[type=submit]').click()
    await page.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 20000 }).catch(() => {})
    if (page.url().endsWith('/login')) {
      await fail(page, 'login', 'gagal login — periksa E2E_EMAIL/E2E_PASSWORD dan konfirmasi email akun uji')
      throw new Error('login gagal')
    }
  } else {
    await page.goto(url(''))
  }

  console.log('Navigasi lewat menu (urutan seperti pengguna):')
  await check(page, 'awal', errors, /Halo,/)
  for (const p of [...PAGES.slice(1), PAGES[0], PAGES[2]]) {
    try {
      await page.getByRole('link', { name: p.menu, exact: true }).first().click({ timeout: 10000 })
    } catch {
      await fail(page, `menu ${p.menu}`, 'menu tidak bisa diklik (sidebar hilang — kemungkinan seluruh aplikasi error)')
      await page.goto(url(p.path))
    }
    await check(page, `menu ${p.menu}`, errors, p.expect)
  }

  console.log('Detail perangkat pertama di Inventaris:')
  await page.getByRole('link', { name: 'Inventaris', exact: true }).first().click()
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
  const firstRow = page.locator('table tbody tr').first()
  await firstRow.waitFor({ timeout: 10000 }).catch(() => {})
  if (await firstRow.count()) {
    await firstRow.click()
    await check(page, 'detail perangkat', errors)
    await page.keyboard.press('Escape')
  } else console.log('  - (belum ada perangkat)')

  console.log('Editor denah lantai pertama:')
  await page.getByRole('link', { name: 'Gedung & Denah', exact: true }).first().click()
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
  const building = page.locator('main a[href*="/buildings/"]').first()
  await building.waitFor({ timeout: 10000 }).catch(() => {})
  if (await building.count()) {
    await building.click()
    await check(page, 'detail gedung', errors)
    const open = page.getByRole('button', { name: /Buka denah/ }).first()
    await open.waitFor({ timeout: 10000 }).catch(() => {})
    if (await open.count()) {
      await open.click()
      await check(page, 'editor denah', errors, /Tambah perangkat/i)
    } else console.log('  - (gedung belum punya lantai)')
  } else console.log('  - (belum ada gedung)')

  console.log('Buka langsung lewat URL (uji fallback halaman GitHub Pages):')
  for (const p of PAGES) {
    await page.goto(url(p.path))
    await check(page, `url /${p.path}`, errors, p.expect)
  }
} catch (e) {
  if (!failures.length) await fail(page, 'skrip', e.message)
} finally {
  await browser.close()
}

if (failures.length) {
  console.log(`\n${failures.length} masalah ditemukan:\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log('\nSemua halaman terbuka tanpa error.')
