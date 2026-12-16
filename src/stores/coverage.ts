import { create } from 'zustand'
import type { Band } from '@/lib/channel-utils'

export const useCoverageSettings = create<{ band: Band; setBand: (b: Band) => void }>((set) => ({
  band: '5GHz',
  setBand: (band) => set({ band }),
}))
