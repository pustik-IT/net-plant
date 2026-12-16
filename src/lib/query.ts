import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 },
  },
})

/** Lempar error PostgREST agar ditangkap TanStack Query */
export function unwrap<R extends { data: unknown; error: { message: string } | null }>(res: R): NonNullable<R['data']> {
  if (res.error) throw new Error(translateDbError(res.error.message))
  return res.data as NonNullable<R['data']>
}

export function translateDbError(msg: string): string {
  if (msg.includes('devices_mac_uniq')) return 'MAC address sudah dipakai perangkat lain'
  if (msg.includes('devices_ip_uniq')) return 'IP address sudah dipakai perangkat lain'
  if (msg.includes('devices_serial_uniq')) return 'Serial number sudah dipakai perangkat lain'
  if (msg.includes('ap_radios_channel_valid')) return 'Channel tidak valid untuk band yang dipilih'
  if (msg.includes('ap_radios_width_valid')) return 'Lebar channel tidak didukung band yang dipilih'
  if (msg.includes('row-level security')) return 'Anda tidak memiliki izin untuk aksi ini'
  if (msg.includes('mac_address_check')) return 'Format MAC address tidak valid'
  return msg
}
