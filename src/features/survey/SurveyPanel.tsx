import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Radar, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { useDeleteScan } from '@/features/api'
import type { SurveyResult } from '@/lib/survey'
import { errorMessage } from '@/lib/utils'

export function SurveyPanel({ point, onClose }: { point: SurveyResult & { scanId?: string }; onClose: () => void }) {
  const { canWrite } = useAuth()
  const del = useDeleteScan()
  const navigate = useNavigate()
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-2 border-b p-4">
        <div>
          <h3 className="font-semibold">Titik survey</h3>
          <div className="mt-1 text-xs text-muted-foreground">{point.label ?? 'tanpa nama'}</div>
        </div>
        <button onClick={onClose} className="rounded p-1 hover:bg-muted" aria-label="Tutup panel"><X className="size-4" /></button>
      </div>
      <div className="space-y-4 p-4 text-sm">
        <dl className="grid grid-cols-2 gap-y-2">
          <dt className="text-muted-foreground">Terukur</dt><dd className="text-right font-semibold tabular-nums">{point.measured} dBm</dd>
          <dt className="text-muted-foreground">Prediksi model</dt><dd className="text-right tabular-nums">{point.predicted ?? '—'} dBm</dd>
          <dt className="text-muted-foreground">Selisih</dt>
          <dd className={`text-right font-semibold tabular-nums ${point.error != null && Math.abs(point.error) > 8 ? 'text-destructive' : ''}`}>
            {point.error == null ? '—' : `${point.error > 0 ? '+' : ''}${point.error} dB`}
          </dd>
        </dl>
        <p className="text-xs text-muted-foreground">
          {point.error == null ? 'Tidak ada AP di band ini untuk dibandingkan.' : point.error < -8 ? 'Jauh lebih lemah dari prediksi — mungkin ada penghalang yang belum digambar.' : point.error > 8 ? 'Jauh lebih kuat dari prediksi — redaman di model mungkin terlalu besar.' : 'Cukup sesuai dengan prediksi (±8 dB).'}
        </p>
        <div className="flex flex-wrap gap-2 border-t pt-4">
          <Button size="sm" variant="outline" onClick={() => navigate('/analyzer')}><Radar /> Buka di WiFi Analyzer</Button>
          {canWrite && (
            <Button size="sm" variant="ghost" className="text-destructive" disabled={del.isPending} onClick={async () => {
              try {
                await del.mutateAsync(point.scanId ?? point.id)
                onClose()
              } catch (err) {
                toast.error(errorMessage(err))
              }
            }}><Trash2 /> Hapus titik</Button>
          )}
        </div>
      </div>
    </div>
  )
}
