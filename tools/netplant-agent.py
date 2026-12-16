#!/usr/bin/env python3
"""
NetPlant Agent — pemantau status perangkat di jaringan lokal.

Agen ini dijalankan di komputer yang berada di jaringan kantor/kampus (PC, server, Raspberry Pi).
Setiap interval, agen:
  1. mengambil daftar perangkat ber-IP dari NetPlant,
  2. melakukan ping ke setiap IP (paralel),
  3. mengirim hasil online/offline + waktu respons ke NetPlant,
  4. (opsional, --scan) memindai WiFi di sekitar dan mengunggahnya ke WiFi Analyzer.

Hanya memakai pustaka standar Python 3.8+. Tidak perlu hak administrator (memakai perintah `ping` sistem).

Contoh:
  python3 netplant-agent.py --url https://<project>.supabase.co/functions/v1/agent --token npa_xxx
  python3 netplant-agent.py --once --dry-run            # uji tanpa mengirim
  python3 netplant-agent.py --scan --location "Ruang server"

Konfigurasi juga bisa lewat variabel lingkungan NETPLANT_URL dan NETPLANT_TOKEN.
"""
import argparse
import concurrent.futures as cf
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime

VERSION = "1.0.0"
IS_WINDOWS = platform.system() == "Windows"
IS_MAC = platform.system() == "Darwin"
RTT_RE = re.compile(r"(?:time|waktu|zeit|temps)[=<]\s*([\d.,]+)\s*ms", re.IGNORECASE)
IPV4_RE = re.compile(r"^(\d{1,3}\.){3}\d{1,3}$")


def log(msg: str) -> None:
    print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] {msg}", flush=True)


def ping_cmd(ip: str, timeout_s: float) -> list:
    if IS_WINDOWS:
        return ["ping", "-n", "1", "-w", str(int(timeout_s * 1000)), ip]
    if IS_MAC:
        return ["ping", "-c", "1", "-W", str(int(timeout_s * 1000)), ip]
    return ["ping", "-c", "1", "-W", str(max(1, int(round(timeout_s)))), ip]


def ping(ip: str, timeout_s: float = 1.0, attempts: int = 2):
    """Kembalikan (online, rtt_ms). Dua kali percobaan agar paket yang hilang sesekali tidak dianggap mati."""
    if not IPV4_RE.match(ip):
        return False, None
    for _ in range(attempts):
        try:
            out = subprocess.run(ping_cmd(ip, timeout_s), capture_output=True, text=True, timeout=timeout_s + 3)
        except (subprocess.TimeoutExpired, OSError):
            continue
        text = (out.stdout or "") + (out.stderr or "")
        # Windows mengembalikan 0 juga untuk "Destination host unreachable" → cek TTL
        ok = out.returncode == 0 and ("ttl=" in text.lower() or not IS_WINDOWS)
        if ok:
            m = RTT_RE.search(text)
            rtt = float(m.group(1).replace(",", ".")) if m else None
            return True, rtt
    return False, None


def wifi_scan():
    """Teks hasil scan WiFi sistem (netsh / nmcli), atau None bila tidak didukung."""
    try:
        if IS_WINDOWS:
            return subprocess.run(["netsh", "wlan", "show", "networks", "mode=bssid"], capture_output=True, text=True, timeout=30).stdout
        if shutil.which("nmcli"):
            return subprocess.run(
                ["nmcli", "-t", "-f", "SSID,BSSID,CHAN,FREQ,SIGNAL,SECURITY", "dev", "wifi", "list", "--rescan", "yes"],
                capture_output=True, text=True, timeout=45,
            ).stdout
    except (subprocess.TimeoutExpired, OSError) as e:
        log(f"Scan WiFi gagal: {e}")
    return None


class Api:
    def __init__(self, url: str, token: str, timeout: float = 20):
        self.url = url.rstrip("/")
        self.token = token
        self.timeout = timeout

    def _req(self, method: str, path: str, body=None):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(
            f"{self.url}/{path}",
            data=data,
            method=method,
            headers={
                "Authorization": f"Bearer {self.token}",
                "Content-Type": "application/json",
                "User-Agent": f"netplant-agent/{VERSION}",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as r:
                return json.loads(r.read().decode() or "{}")
        except urllib.error.HTTPError as e:
            detail = e.read().decode(errors="replace")[:300]
            raise RuntimeError(f"HTTP {e.code}: {detail}") from None

    def devices(self):
        return self._req("GET", "devices").get("devices", [])

    def report(self, results, scan=None):
        body = {"results": results}
        if scan:
            body["scan"] = scan
        return self._req("POST", "report", body)


def run_cycle(api: Api, args) -> None:
    devices = api.devices()
    log(f"{len(devices)} perangkat untuk dipantau")
    results = []
    with cf.ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = {pool.submit(ping, d["ip"], args.timeout): d for d in devices}
        for f in cf.as_completed(futures):
            d = futures[f]
            online, rtt = f.result()
            results.append({"device_id": d["id"], "online": online, "rtt_ms": rtt})
            if args.verbose or not online:
                log(f"  {'ONLINE ' if online else 'OFFLINE'} {d['name']:<24} {d['ip']:<15} {'' if rtt is None else f'{rtt} ms'}")
    up = sum(1 for r in results if r["online"])
    log(f"Online {up}/{len(results)}")

    scan = None
    if args.scan:
        text = wifi_scan()
        if text:
            scan = {"text": text, "location": args.location, "floor_id": args.floor_id}
        else:
            log("Scan WiFi tidak tersedia di sistem ini (butuh Windows netsh atau Linux nmcli)")

    if args.dry_run:
        log("Mode uji (--dry-run): hasil tidak dikirim")
        print(json.dumps({"results": results, "scan_bytes": len(scan["text"]) if scan else 0}, indent=2))
        return
    res = api.report(results, scan)
    log(f"Terkirim: {res.get('updated', 0)} diperbarui" + (f", scan {res.get('networks')} jaringan" if res.get("scan_id") else ""))


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description="NetPlant Agent — pemantau status perangkat di jaringan lokal")
    p.add_argument("--url", default=os.environ.get("NETPLANT_URL"), help="URL fungsi agen, mis. https://<project>.supabase.co/functions/v1/agent")
    p.add_argument("--token", default=os.environ.get("NETPLANT_TOKEN"), help="Token agen (npa_…) dari Pengaturan NetPlant")
    p.add_argument("--interval", type=int, default=300, help="Jeda antar siklus dalam detik (default 300)")
    p.add_argument("--once", action="store_true", help="Jalankan satu siklus lalu keluar (cocok untuk cron / Task Scheduler)")
    p.add_argument("--workers", type=int, default=32, help="Jumlah ping paralel (default 32)")
    p.add_argument("--timeout", type=float, default=1.0, help="Batas waktu ping per percobaan, detik (default 1)")
    p.add_argument("--scan", action="store_true", help="Ikut memindai WiFi sekitar dan mengunggahnya ke WiFi Analyzer")
    p.add_argument("--location", default=None, help="Nama lokasi agen untuk hasil scan WiFi")
    p.add_argument("--floor-id", default=None, help="ID lantai NetPlant untuk hasil scan WiFi (opsional)")
    p.add_argument("--dry-run", action="store_true", help="Uji: ping & tampilkan hasil tanpa mengirim")
    p.add_argument("-v", "--verbose", action="store_true", help="Tampilkan semua perangkat, bukan hanya yang offline")
    args = p.parse_args(argv)

    if not args.url or not args.token:
        p.error("--url dan --token wajib (atau set NETPLANT_URL / NETPLANT_TOKEN)")
    if not args.token.startswith("npa_"):
        p.error("Token agen harus diawali 'npa_'")

    api = Api(args.url, args.token)
    log(f"NetPlant Agent {VERSION} di {platform.node()} ({platform.system()})")
    while True:
        try:
            run_cycle(api, args)
        except Exception as e:  # jaringan putus, token dicabut, dsb. — coba lagi siklus berikutnya
            log(f"Gagal: {e}")
            if args.once:
                return 1
        if args.once:
            return 0
        time.sleep(max(30, args.interval))


if __name__ == "__main__":
    sys.exit(main())
