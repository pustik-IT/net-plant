import { CheckCircle2, CircleAlert, XCircle } from 'lucide-react'
import { Badge, type BadgeTone } from '@/components/ui/badge'
import { LEVEL_LABEL, type ChannelLoad, type Level } from '@/lib/wifiAnalysis'

export const LEVEL_TONE: Record<Level, BadgeTone> = { aman: 'green', sedang: 'yellow', padat: 'red' }
export const LEVEL_ICON: Record<Level, typeof CheckCircle2> = { aman: CheckCircle2, sedang: CircleAlert, padat: XCircle }
export const LEVEL_RANK: Record<Level, number> = { aman: 0, sedang: 1, padat: 2 }

/** Status channel: ikon + teks + warna (tidak bergantung warna saja). */
export function LevelBadge({ load, showChannel }: { load: ChannelLoad; showChannel?: boolean }) {
  const Icon = LEVEL_ICON[load.level]
  return (
    <Badge tone={LEVEL_TONE[load.level]}>
      <Icon className="size-3" />
      {showChannel && <>Ch {load.channel} · </>}
      {LEVEL_LABEL[load.level]}
    </Badge>
  )
}

export const describeLoad = (l: ChannelLoad) =>
  l.count === 0 ? 'tidak ada jaringan lain' : `${l.count} jaringan, terkuat ${l.strongest} dBm, beban ${l.loadDbm} dBm`
