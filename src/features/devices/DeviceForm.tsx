import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import { useApModels, useFloors, useNetworkModels, useVlans, useRooms, useSaveDevice, type Device } from '@/features/api'
import { deviceSchema, type DeviceFormInput, type DeviceFormValues } from '@/lib/validators'
import { DEVICE_TYPE_LABEL, MOUNT_LABEL, STATUS_LABEL } from '@/lib/constants'
import { Constants, type TablesUpdate } from '@/types/database.types'
import { errorMessage } from '@/lib/utils'
import { portSummary } from '@/lib/networkModels'
import { ipToInt, subnetOf } from '@/lib/ipam'

type Props = {
  device?: Device | null
  defaults?: Partial<TablesUpdate<'devices'>>
  onSaved?: (device: Device) => void
  onCancel?: () => void
  compact?: boolean
}

function toFormValues(d?: Partial<Device> | null): DeviceFormInput {
  return {
    name: d?.name ?? '',
    type: d?.type ?? 'access_point',
    status: d?.status ?? 'active',
    floor_id: d?.floor_id ?? '',
    room_id: d?.room_id ?? '',
    brand: d?.brand ?? '',
    model: d?.model ?? '',
    serial_number: d?.serial_number ?? '',
    mac_address: d?.mac_address ?? '',
    ip_address: d?.ip_address ? String(d.ip_address) : '',
    firmware: d?.firmware ?? '',
    mount: d?.mount ?? null,
    install_date: d?.install_date ?? '',
    warranty_until: d?.warranty_until ?? '',
    eol_date: d?.eol_date ?? '',
    coverage_radius_m: d?.coverage_radius_m ?? 12,
    coverage_mode: d?.coverage_mode ?? 'auto',
    ap_model_id: d?.ap_model_id ?? '',
    network_model_id: d?.network_model_id ?? '',
    power_draw_w: d?.power_draw_w ?? null,
    notes: d?.notes ?? '',
  }
}

export function DeviceForm({ device, defaults, onSaved, onCancel, compact }: Props) {
  const { canWrite } = useAuth()
  const save = useSaveDevice()
  const floors = useFloors()
  const models = useApModels()
  const netModels = useNetworkModels()
  const vlans = useVlans()
  const form = useForm<DeviceFormInput, unknown, DeviceFormValues>({
    resolver: zodResolver(deviceSchema),
    defaultValues: toFormValues({ ...defaults, ...device } as Device),
  })
  const { register, handleSubmit, watch, reset, setValue, formState } = form
  const floorId = watch('floor_id') || ''
  const type = watch('type')
  const coverageMode = watch('coverage_mode')
  const netModelId = watch('network_model_id')
  const isNet = type === 'switch' || type === 'router'
  const netOptions = (netModels.data ?? []).filter((m) => m.device_type === type)
  const selectedNet = netOptions.find((m) => m.id === netModelId)
  const rooms = useRooms(floorId)

  useEffect(() => {
    reset(toFormValues({ ...defaults, ...device } as Device))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device?.id, device?.updated_at, reset])

  async function onSubmit(values: DeviceFormValues) {
    try {
      const payload: TablesUpdate<'devices'> = {
        ...values,
        mount: values.mount || null,
        floor_id: values.floor_id || null,
        room_id: values.room_id || null,
        ap_model_id: values.type === 'access_point' ? values.ap_model_id || null : null,
        network_model_id: values.type === 'switch' || values.type === 'router' ? values.network_model_id || null : null,
      }
      if (!device && defaults) {
        payload.pos_x = defaults.pos_x ?? null
        payload.pos_y = defaults.pos_y ?? null
      }
      if (device && payload.floor_id !== device.floor_id) {
        payload.pos_x = null // pindah lantai: posisi lama tidak berlaku
        payload.pos_y = null
      }
      const saved = await save.mutateAsync({ id: device?.id, ...payload })
      toast.success(device ? 'Perangkat disimpan' : 'Perangkat ditambahkan')
      onSaved?.(saved)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const e = formState.errors
  const grid = compact ? 'grid grid-cols-1 gap-3' : 'grid grid-cols-1 gap-3 sm:grid-cols-2'

  return (
    <form onSubmit={handleSubmit(onSubmit)} className={grid}>
      <fieldset disabled={!canWrite} className="contents">
        <Field label="Nama perangkat" error={e.name?.message} className={compact ? '' : 'sm:col-span-2'}>
          <Input {...register('name')} placeholder="AP-L1-01" />
        </Field>
        <Field label="Tipe">
          <Select {...register('type')}>
            {Constants.public.Enums.device_type.map((t) => <option key={t} value={t}>{DEVICE_TYPE_LABEL[t]}</option>)}
          </Select>
        </Field>
        <Field label="Status">
          <Select {...register('status')}>
            {Constants.public.Enums.device_status.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </Select>
        </Field>
        <Field label="Lantai">
          <Select {...register('floor_id', { onChange: () => setValue('room_id', '') })}>
            <option value="">— Belum ditempatkan —</option>
            {floors.data?.map((f) => <option key={f.id} value={f.id}>{f.buildings?.name} · {f.name}</option>)}
          </Select>
        </Field>
        <Field label="Ruangan">
          <Select {...register('room_id')} disabled={!floorId}>
            <option value="">—</option>
            {rooms.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        </Field>
        {type === 'access_point' && (
          <Field label="Model AP (katalog spesifikasi)" className={compact ? '' : 'sm:col-span-2'}>
            <Select
              {...register('ap_model_id', {
                onChange: (e) => {
                  const m = models.data?.find((x) => x.id === e.target.value)
                  if (m) {
                    setValue('brand', m.brand)
                    setValue('model', m.model)
                  }
                },
              })}
            >
              <option value="">— Tidak dari katalog (pakai nilai default) —</option>
              {Object.entries(
                (models.data ?? []).reduce<Record<string, typeof models.data & object>>((acc, m) => {
                  ;(acc[m.brand] ??= []).push(m)
                  return acc
                }, {}),
              ).map(([b, list]) => (
                <optgroup key={b} label={b}>
                  {list.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.model}{m.wifi_standard ? ` · ${m.wifi_standard}` : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>
        )}
        {isNet && (
          <Field label={`Model ${type === 'switch' ? 'switch' : 'router'} (katalog)`} className={compact ? '' : 'sm:col-span-2'}>
            <Select
              {...register('network_model_id', {
                onChange: (e) => {
                  const m = netOptions.find((x) => x.id === e.target.value)
                  if (m) {
                    setValue('brand', m.brand)
                    setValue('model', m.model)
                  }
                },
              })}
            >
              <option value="">— Tidak dari katalog —</option>
              {Object.entries(
                netOptions.reduce<Record<string, typeof netOptions>>((acc, m) => {
                  ;(acc[m.brand] ??= []).push(m)
                  return acc
                }, {}),
              ).map(([b, list]) => (
                <optgroup key={b} label={b}>
                  {list.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.model}{m.layer ? ` · ${m.layer}` : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
            {selectedNet && <p className="mt-1 text-xs text-muted-foreground">{portSummary(selectedNet)}</p>}
          </Field>
        )}
        <Field label="Merek">
          <Input {...register('brand')} placeholder="Ubiquiti" />
        </Field>
        <Field label="Model">
          <Input {...register('model')} placeholder="U6 Pro" />
        </Field>
        <Field label="Serial number" error={e.serial_number?.message}>
          <Input {...register('serial_number')} />
        </Field>
        <Field label="MAC address" error={e.mac_address?.message}>
          <Input {...register('mac_address')} placeholder="AA:BB:CC:DD:EE:FF" className="font-mono" />
        </Field>
        <Field label="IP address" error={e.ip_address?.message}>
          <Input {...register('ip_address')} placeholder="10.10.1.11" className="font-mono" />
          {(() => {
            const ip = watch('ip_address')
            if (!ip || ipToInt(ip) == null || !vlans.data?.length) return null
            const v = subnetOf(ip, vlans.data)
            return v
              ? <p className="mt-1 text-xs text-muted-foreground">VLAN {v.vlan_id} · {v.name} ({v.subnet})</p>
              : <p className="mt-1 text-xs text-amber-600">Di luar semua subnet VLAN yang terdaftar</p>
          })()}
        </Field>
        <Field label="Firmware">
          <Input {...register('firmware')} />
        </Field>
        <Field label="Pemasangan">
          <Select {...register('mount', { setValueAs: (v) => v || null })}>
            <option value="">—</option>
            {Constants.public.Enums.mount_type.map((m) => <option key={m} value={m}>{MOUNT_LABEL[m]}</option>)}
          </Select>
        </Field>
        {!isNet && type !== 'rack' && type !== 'patch_panel' && type !== 'lan_port' && (
          <Field label="Daya PoE (W)" error={e.power_draw_w?.message}>
            <Input type="number" step="0.1" min={0} {...register('power_draw_w')} placeholder={type === 'access_point' ? 'dari katalog / estimasi' : 'kosong = tidak ditenagai PoE'} />
          </Field>
        )}
        <Field label="Tanggal pasang">
          <Input type="date" {...register('install_date')} />
        </Field>
        <Field label="Garansi sampai">
          <Input type="date" {...register('warranty_until')} />
        </Field>
        <Field label="Akhir dukungan vendor (EoL)">
          <Input type="date" {...register('eol_date')} />
        </Field>
        {type === 'access_point' && (
          <Field label="Coverage di denah">
            <Select {...register('coverage_mode')}>
              <option value="auto">Otomatis dari spesifikasi radio</option>
              <option value="manual">Manual (radius tetap)</option>
            </Select>
          </Field>
        )}
        {type === 'access_point' && coverageMode === 'manual' && (
          <Field label="Radius coverage manual (m)" error={e.coverage_radius_m?.message}>
            <Input type="number" step="0.5" {...register('coverage_radius_m')} />
          </Field>
        )}
        <Field label="Catatan" className={compact ? '' : 'sm:col-span-2'}>
          <Textarea {...register('notes')} />
        </Field>
      </fieldset>
      {canWrite && (
        <div className={`flex justify-end gap-2 ${compact ? '' : 'sm:col-span-2'}`}>
          {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Batal</Button>}
          <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Menyimpan…' : 'Simpan'}</Button>
        </div>
      )}
    </form>
  )
}
