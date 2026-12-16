import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { AlertTriangle, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/features/auth/AuthProvider'
import { useDeleteRadio, useSaveRadio, type ApModel, type Radio } from '@/features/api'
import { modelGain, modelMaxTx, DEFAULT_GAIN } from '@/lib/coverage'
import { CHANNELS, WIDTHS, channelColor, type Band } from '@/lib/channel-utils'
import { parseSsids, radioSchema, type RadioFormInput, type RadioFormValues } from '@/lib/validators'
import { errorMessage } from '@/lib/utils'
import { isAllowed, radioIssues } from '@/lib/dataQuality'

function RadioForm({ deviceId, radio, model, onDone }: { deviceId: string; radio?: Radio; model?: ApModel; onDone: () => void }) {
  const save = useSaveRadio()
  const { register, handleSubmit, watch, setValue, formState } = useForm<RadioFormInput, unknown, RadioFormValues>({
    resolver: zodResolver(radioSchema),
    defaultValues: {
      band: radio?.band ?? '5GHz',
      channel: radio?.channel ?? 36,
      channel_width: radio?.channel_width ?? 20,
      tx_power_dbm: radio?.tx_power_dbm ?? '',
      antenna_gain_dbi: radio?.antenna_gain_dbi ?? '',
      ssid_text: radio?.ssid_list.join(', ') ?? '',
      max_clients: radio?.max_clients ?? '',
    },
  })
  const band = watch('band') as Band
  const maxTx = modelMaxTx(model, band)
  const catalogGain = modelGain(model, band)
  const txVal = watch('tx_power_dbm')
  const gainVal = watch('antenna_gain_dbi')
  const tx = txVal === '' || txVal == null ? maxTx : Number(txVal)
  const issues = radioIssues({
    band,
    channel: Number(watch('channel')),
    channel_width: Number(watch('channel_width')),
    tx_power_dbm: txVal === '' || txVal == null ? null : Number(txVal),
  })
  const gain = gainVal === '' || gainVal == null ? catalogGain ?? DEFAULT_GAIN : Number(gainVal)

  async function onSubmit(v: RadioFormValues) {
    try {
      await save.mutateAsync({
        id: radio?.id,
        device_id: deviceId,
        band: v.band,
        channel: v.channel,
        channel_width: v.channel_width,
        tx_power_dbm: v.tx_power_dbm,
        antenna_gain_dbi: v.antenna_gain_dbi,
        max_clients: v.max_clients,
        ssid_list: parseSsids(v.ssid_text),
      })
      toast.success('Data radio disimpan')
      onDone()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }
  const e = formState.errors
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/30 p-3">
      <Field label="Band">
        <Select
          {...register('band', {
            onChange: (ev) => {
              const b = ev.target.value as Band
              setValue('channel', CHANNELS[b][0])
              setValue('channel_width', 20)
            },
          })}
        >
          <option value="2.4GHz">2.4 GHz</option>
          <option value="5GHz">5 GHz</option>
          <option value="6GHz">6 GHz</option>
        </Select>
      </Field>
      <Field label="Channel" error={e.channel?.message}>
        <Select {...register('channel')}>
          {CHANNELS[band].map((c) => <option key={c} value={c}>{c}{isAllowed(band, c) ? '' : ' — tidak diizinkan di ID'}</option>)}
        </Select>
      </Field>
      <Field label="Lebar (MHz)" error={e.channel_width?.message}>
        <Select {...register('channel_width')}>
          {WIDTHS[band].map((w) => <option key={w} value={w}>{w}</option>)}
        </Select>
      </Field>
      <Field label={`TX power (dBm)${maxTx != null ? ` · maks ${maxTx}` : ''}`} error={e.tx_power_dbm?.message}>
        <Input type="number" step="0.5" placeholder={maxTx != null ? String(maxTx) : ''} {...register('tx_power_dbm')} />
      </Field>
      <Field label="Gain antena (dBi)" error={e.antenna_gain_dbi?.message}>
        <Input type="number" step="0.1" placeholder={catalogGain != null ? `${catalogGain} (katalog)` : `${DEFAULT_GAIN} (default)`} {...register('antenna_gain_dbi')} />
      </Field>
      <div className="flex flex-col justify-end text-xs text-muted-foreground">
        <span>EIRP ≈ <b className="text-foreground">{tx != null ? (tx + gain).toFixed(1) : '?'} dBm</b></span>
        {maxTx != null && tx != null && tx > maxTx && <span className="text-destructive">Melebihi TX maks model ({maxTx} dBm)</span>}
      </div>
      {issues.length > 0 && (
        <div className="col-span-2 space-y-1 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          {issues.map((i) => (
            <p key={i.kind} className="flex gap-1.5"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{i.text}</p>
          ))}
          <p className="opacity-80">Tetap bisa disimpan bila memang begitu konfigurasi di perangkat — tetapi sebaiknya perangkatnya ikut diubah.</p>
        </div>
      )}
      <Field label="SSID (pisahkan dengan koma)" className="col-span-2">
        <Textarea rows={2} className="min-h-0" {...register('ssid_text')} />
      </Field>
      <Field label="Maks. klien" error={e.max_clients?.message}>
        <Input type="number" {...register('max_clients')} />
      </Field>
      <div className="flex items-end justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>Batal</Button>
        <Button type="submit" size="sm" disabled={save.isPending}>Simpan</Button>
      </div>
    </form>
  )
}

export function RadioEditor({ deviceId, radios, conflicted, model }: { deviceId: string; radios: Radio[]; conflicted?: Set<string>; model?: ApModel }) {
  const { canWrite } = useAuth()
  const del = useDeleteRadio()
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const sorted = [...radios].sort((a, b) => a.band.localeCompare(b.band))

  return (
    <div className="flex flex-col gap-2">
      {sorted.length === 0 && editing !== 'new' && <p className="text-sm text-muted-foreground">Belum ada data radio/channel.</p>}
      {sorted.map((r) =>
        editing === r.id ? (
          <RadioForm key={r.id} deviceId={deviceId} radio={r} model={model} onDone={() => setEditing(null)} />
        ) : (
          <div key={r.id} className="flex items-start gap-3 rounded-lg border p-3">
            <div className="flex size-10 shrink-0 flex-col items-center justify-center rounded-md text-white" style={{ background: channelColor(r.band, r.channel) }}>
              <span className="text-[10px] leading-none opacity-80">CH</span>
              <span className="text-sm font-bold leading-none">{r.channel}</span>
            </div>
            <div className="min-w-0 flex-1 text-sm">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium">{r.band}</span>
                <span className="text-muted-foreground">· {r.channel_width} MHz</span>
                {r.tx_power_dbm != null && <span className="text-muted-foreground">· {r.tx_power_dbm} dBm</span>}
                {r.antenna_gain_dbi != null && <span className="text-muted-foreground">· {r.antenna_gain_dbi} dBi</span>}
                {conflicted?.has(r.id) && <Badge tone="red">Bentrok</Badge>}
                {radioIssues(r).map((i) => (
                  <Badge key={i.kind} tone={i.severity === 'error' ? 'red' : 'yellow'} title={i.text}>
                    {i.kind === 'daya' ? 'Daya tidak lazim' : 'Di luar regulasi'}
                  </Badge>
                ))}
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {r.ssid_list.length ? r.ssid_list.join(', ') : 'Tanpa SSID'}
                {r.max_clients ? ` · maks ${r.max_clients} klien` : ''}
              </p>
            </div>
            {canWrite && (
              <div className="flex shrink-0">
                <Button size="icon" variant="ghost" onClick={() => setEditing(r.id)} aria-label="Edit radio"><Pencil /></Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="text-destructive"
                  aria-label="Hapus radio"
                  onClick={async () => {
                    try {
                      await del.mutateAsync(r.id)
                      toast.success('Radio dihapus')
                    } catch (err) {
                      toast.error(errorMessage(err))
                    }
                  }}
                >
                  <Trash2 />
                </Button>
              </div>
            )}
          </div>
        ),
      )}
      {editing === 'new' && <RadioForm deviceId={deviceId} model={model} onDone={() => setEditing(null)} />}
      {canWrite && editing !== 'new' && (
        <Button size="sm" variant="outline" onClick={() => setEditing('new')} className="self-start">
          <Plus /> Tambah radio
        </Button>
      )}
    </div>
  )
}
