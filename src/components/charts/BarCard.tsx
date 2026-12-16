import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useTheme } from '@/stores/theme'
import { tableCls } from '@/components/ui/misc'

type Datum = { label: string; value: number }

/** Grafik batang satu seri (palet slot 1), dengan tooltip dan tampilan tabel */
export function BarCard({ title, description, data, unit = '', height = 220 }: { title: string; description?: string; data: Datum[]; unit?: string; height?: number }) {
  const dark = useTheme((s) => s.theme === 'dark')
  const [asTable, setAsTable] = useState(false)
  const series = dark ? '#338ced' : '#257de0'
  const text = dark ? '#9c9c9c' : '#64748b'
  const grid = dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)'
  const surface = dark ? '#111827' : '#ffffff'

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between">
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription className="mt-1">{description}</CardDescription>}
        </div>
        {data.length > 0 && (
          <button onClick={() => setAsTable((v) => !v)} className="text-xs text-muted-foreground hover:text-foreground">
            {asTable ? 'Grafik' : 'Tabel'}
          </button>
        )}
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Belum ada data</p>
        ) : asTable ? (
          <div className={tableCls.wrap}>
            <table className={tableCls.table}>
              <tbody>
                {data.map((d) => (
                  <tr key={d.label}>
                    <td className={tableCls.td}>{d.label}</td>
                    <td className={`${tableCls.td} text-right tabular-nums`}>{d.value.toLocaleString('id-ID')}{unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={height}>
            <BarChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }} barCategoryGap="30%">
              <CartesianGrid vertical={false} stroke={grid} />
              <XAxis dataKey="label" tick={{ fill: text, fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />
              <YAxis tick={{ fill: text, fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip
                cursor={{ fill: grid }}
                contentStyle={{ background: surface, border: '1px solid var(--border)', borderRadius: 8, fontSize: 12, color: 'var(--fg)' }}
                formatter={(v) => [`${Number(v).toLocaleString('id-ID')}${unit}`, title]}
              />
              <Bar dataKey="value" fill={series} radius={[4, 4, 0, 0]} maxBarSize={36} stroke={surface} strokeWidth={2} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  )
}
