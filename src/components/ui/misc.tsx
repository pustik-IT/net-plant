import type { ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('size-5 animate-spin text-muted-foreground', className)} />
}

export function PageLoader() {
  return (
    <div className="flex h-full min-h-60 items-center justify-center">
      <Spinner className="size-6" />
    </div>
  )
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-10 text-center">
      {icon && <div className="text-muted-foreground">{icon}</div>}
      <p className="font-medium">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: string }[] }) {
  return (
    <div role="tablist" className="inline-flex max-w-full flex-wrap gap-0.5 rounded-lg bg-muted p-1">
      {items.map((it) => (
        <button
          key={it.value}
          role="tab"
          aria-selected={value === it.value}
          onClick={() => onChange(it.value)}
          className={cn('whitespace-nowrap rounded-md px-3 py-1 text-sm transition-colors', value === it.value ? 'bg-card shadow-sm font-medium' : 'text-muted-foreground hover:text-foreground')}
        >
          {it.label}
        </button>
      ))}
    </div>
  )
}

export const tableCls = {
  wrap: 'np-scroll-x overflow-x-auto rounded-xl border bg-card',
  table: 'w-full text-sm',
  /** tabel dengan kolom aksi di paling kanan: di HP kolom itu menempel di tepi kanan agar tombolnya selalu terlihat */
  tableActions: 'np-sticky-last w-full text-sm',
  th: 'whitespace-nowrap border-b bg-muted/50 px-3 py-2 text-left text-xs font-medium text-muted-foreground',
  td: 'whitespace-nowrap border-b px-3 py-2',
}
