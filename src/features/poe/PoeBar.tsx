import { Badge, type BadgeTone } from '@/components/ui/badge'
import type { PoeBudget, PoeLevel } from '@/lib/poe'
import { cn } from '@/lib/utils'

export const POE_LEVEL_LABEL: Record<PoeLevel, string> = { ok: 'Aman', warn: 'Hampir penuh', over: 'Melebihi budget', unknown: 'Budget tidak diketahui' }
export const POE_LEVEL_TONE: Record<PoeLevel, BadgeTone> = { ok: 'green', warn: 'yellow', over: 'red', unknown: 'gray' }

/** Batang pemakaian PoE: terpakai vs budget, dengan label angka & status (tidak mengandalkan warna saja). */
export function PoeBar({ b }: { b: PoeBudget }) {
  const pct = b.ratio != null ? Math.min(100, b.ratio * 100) : null
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="tabular-nums">
          <b>{b.usedW} W</b>
          {b.budgetW != null ? <> dari {b.budgetW} W ({Math.round((b.ratio ?? 0) * 100)}%)</> : ' (budget belum diisi di katalog)'}
        </span>
        <Badge tone={POE_LEVEL_TONE[b.level]}>{POE_LEVEL_LABEL[b.level]}</Badge>
      </div>
      {pct != null && (
        <div className="mt-1.5 h-2 rounded-full bg-muted" role="meter" aria-valuemin={0} aria-valuemax={b.budgetW ?? 0} aria-valuenow={b.usedW} aria-label="Pemakaian PoE">
          <div
            className={cn('h-2 rounded-full', b.level === 'over' ? 'bg-red-500' : b.level === 'warn' ? 'bg-amber-500' : 'bg-emerald-500')}
            style={{ width: `${Math.max(2, pct)}%` }}
          />
        </div>
      )}
      {b.hasEstimate && <p className="mt-1 text-xs text-muted-foreground">Sebagian nilai masih estimasi (daya AP belum diisi atau port belum dipetakan).</p>}
    </div>
  )
}
