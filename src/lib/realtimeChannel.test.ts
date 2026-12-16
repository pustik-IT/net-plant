import { describe, expect, it } from 'vitest'
import { createClient } from '@supabase/supabase-js'

describe('realtime channel', () => {
  const sb = createClient('http://127.0.0.1:9', 'anon-key', { realtime: { params: {} } })
  const on = (c: ReturnType<typeof sb.channel>) => c.on('postgres_changes', { event: '*', schema: 'public', table: 't' }, () => {})
  it('nama sama saat channel lama belum dilepas -> error', () => {
    const a = on(sb.channel('device-monitor')).subscribe()
    expect(() => on(sb.channel('device-monitor'))).toThrow(/after `subscribe\(\)`/)
    sb.removeChannel(a)
  })
  it('nama unik -> aman', () => {
    let n = 0
    const u = (b: string) => `${b}:${++n}`
    const a = on(sb.channel(u('device-monitor'))).subscribe()
    expect(() => on(sb.channel(u('device-monitor'))).subscribe()).not.toThrow()
    sb.removeChannel(a)
  })
})
