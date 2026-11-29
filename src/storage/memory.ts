import { defaultPreferences } from '../domain/defaults.ts'
import type {
  AquariumSnapshot,
  CareLog,
  Livestock,
  Preferences,
  Species,
  StockingProposal,
  StoredPhoto,
  Tank,
  WaterTest,
} from '../domain/types.ts'
import { isValidTimeZone } from '../domain/time.ts'
import { createBackup, parseBackup, photosFromBackup } from './backup.ts'
import { StorageError } from './errors.ts'
import { SCHEMA_VERSION } from './schema.ts'
import { RESTORE_ACKNOWLEDGEMENT, type TankkeeperStore } from './store.ts'

export interface MemorySeed {
  preferences?: Preferences
  preferencesReadable?: boolean
  tanks?: Tank[]
  livestock?: Livestock[]
  waterTests?: WaterTest[]
  careLogs?: CareLog[]
  species?: Species[]
  proposals?: StockingProposal[]
  photos?: StoredPhoto[]
  issues?: string[]
}

function publish(state: AquariumSnapshot): AquariumSnapshot {
  return {
    schemaVersion: state.schemaVersion,
    preferences: { ...state.preferences },
    preferencesReadable: state.preferencesReadable,
    tanks: state.tanks.map((item) => ({ ...item })),
    livestock: state.livestock.map((item) => ({ ...item })),
    waterTests: state.waterTests.map((item) => ({ ...item })),
    careLogs: state.careLogs.map((item) => ({ ...item })),
    species: state.species.map((item) => ({ ...item, guidance: { ...item.guidance } })),
    proposals: state.proposals.map((item) => ({ ...item })),
    photos: state.photos.map((item) => ({ ...item })),
    issues: [...state.issues],
  }
}

export function createMemoryStore(seed: MemorySeed = {}): TankkeeperStore {
  let state: AquariumSnapshot = {
    schemaVersion: SCHEMA_VERSION,
    preferences: seed.preferences ?? defaultPreferences('2024-01-01T00:00:00.000Z'),
    preferencesReadable: seed.preferencesReadable ?? true,
    tanks: seed.tanks ?? [],
    livestock: seed.livestock ?? [],
    waterTests: seed.waterTests ?? [],
    careLogs: seed.careLogs ?? [],
    species: seed.species ?? [],
    proposals: seed.proposals ?? [],
    photos: seed.photos ?? [],
    issues: seed.issues ?? [],
  }

  return {
    async load() {
      return publish(state)
    },
    async saveTimeZone(timeZone: string) {
      if (!isValidTimeZone(timeZone)) {
        throw new StorageError('failed', 'That timezone is not recognized. The saved timezone was not changed.')
      }
      const now = new Date().toISOString()
      state = {
        ...state,
        preferencesReadable: true,
        preferences: {
          recordKind: 'preferences',
          id: 'preferences',
          volumeUnit: 'L',
          lengthUnit: 'cm',
          temperatureUnit: 'C',
          timeZone,
          updatedAt: now,
        },
        issues: state.issues.filter((issue) => !issue.startsWith('Saved settings')),
      }
      return publish(state)
    },
    async exportBackup() {
      return createBackup(state)
    },
    async restoreBackup(input: unknown, acknowledgement: string) {
      if (acknowledgement !== RESTORE_ACKNOWLEDGEMENT) {
        throw new StorageError('refused', 'Records were not changed. Restore needs an explicit confirmation.')
      }
      const parsed = parseBackup(input)
      if (!parsed.ok) {
        throw new StorageError(
          'invalid-backup',
          `Records were not changed. ${parsed.errors[0] ?? 'The backup is not valid.'}`,
        )
      }
      let photos: StoredPhoto[]
      try {
        photos = photosFromBackup(parsed.backup.collections.photos)
      } catch {
        throw new StorageError('invalid-backup', 'Records were not changed. A photo in the backup could not be read.')
      }
      state = {
        schemaVersion: SCHEMA_VERSION,
        preferences: parsed.backup.preferences,
        preferencesReadable: true,
        tanks: parsed.backup.collections.tanks,
        livestock: parsed.backup.collections.livestock,
        waterTests: parsed.backup.collections.waterTests,
        careLogs: parsed.backup.collections.careLogs,
        species: parsed.backup.collections.species,
        proposals: parsed.backup.collections.proposals,
        photos,
        issues: [],
      }
      return publish(state)
    },
    close() {},
  }
}
