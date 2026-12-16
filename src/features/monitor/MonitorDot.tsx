import { cn } from '@/lib/utils'
import { MONITOR_LABEL, ago, monitorState } from '@/lib/monitor'
import type { DeviceMonitor } from '@/features/api'

const DOT: Record<string, string> = {
  online: 'bg-emerald-500',
  offline: 'bg-red-500',
  stale: 'bg-amber-400',
  unmonitored: 'bg-slate-300 dark:bg-slate-600',
}

/** Titik status jaringan + teks (tidak hanya warna). */
export function MonitorDot({ row, showText = true, className }: { row: DeviceMonitor | undefined; showText?: boolean; className?: string }) {
  const state = monitorState(row)
  const title =
    state === 'online' ? `Online · ${row?.rtt_ms != null ? `${row.rtt_ms} ms · ` : ''}dicek ${ago(row?.last_check_at)}`
    : state === 'offline' ? `Offline · terakhir terlihat ${ago(row?.last_seen_at)}`
    : state === 'stale' ? `Agen tidak melapor sejak ${ago(row?.last_check_at)}`
    : 'Tidak dipantau agen'
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs', className)} title={title}>
      <span className={cn('size-2 rounded-full', DOT[state])} />
      {showText && <span className={state === 'offline' ? 'font-medium text-red-600 dark:text-red-400' : 'text-muted-foreground'}>{MONITOR_LABEL[state]}</span>}
    </span>
  )
}
