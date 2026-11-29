import type { AquariumSnapshot } from '../domain/types.ts'
import type { TankkeeperBackup } from './backup.ts'

export const RESTORE_ACKNOWLEDGEMENT = 'replace-records-on-this-device' as const

export interface TankkeeperStore {
  load(): Promise<AquariumSnapshot>
  saveTimeZone(timeZone: string): Promise<AquariumSnapshot>
  exportBackup(): Promise<TankkeeperBackup>
  restoreBackup(input: unknown, acknowledgement: string): Promise<AquariumSnapshot>
  close(): void
}
