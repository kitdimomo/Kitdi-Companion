import { defaultPreferences } from '../domain/defaults.ts'
import type { AquariumSnapshot, Preferences } from '../domain/types.ts'
import { isValidTimeZone, parseInstant } from '../domain/time.ts'
import {
  createBackup,
  createReadContext,
  isRecord,
  parseBackup,
  photosFromBackup,
  readCareLog,
  readLivestock,
  readPreferences,
  readProposal,
  readSpecies,
  readStoredPhoto,
  readTank,
  readWaterTest,
  type ReadContext,
} from './backup.ts'
import { StorageError, toStorageError } from './errors.ts'
import {
  applyMigrations,
  DATABASE_NAME,
  SCHEMA_VERSION,
  STORE_NAMES,
  type DatabaseMeta,
  type SchemaBuilder,
  type StoreName,
} from './schema.ts'
import { RESTORE_ACKNOWLEDGEMENT, type TankkeeperStore } from './store.ts'

interface RawDump {
  meta: unknown
  preferences: unknown
  tanks: unknown[]
  livestock: unknown[]
  waterTests: unknown[]
  careLogs: unknown[]
  species: unknown[]
  proposals: unknown[]
  photos: unknown[]
}

function idbSchemaBuilder(db: IDBDatabase): SchemaBuilder {
  return {
    hasStore(name: string) {
      return db.objectStoreNames.contains(name)
    },
    createStore(name: StoreName) {
      db.createObjectStore(name, { keyPath: 'id' })
    },
  }
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false
    const fail = (error: unknown) => {
      if (settled) return
      settled = true
      reject(toStorageError(error))
    }
    tx.oncomplete = () => {
      if (settled) return
      settled = true
      resolve()
    }
    tx.onabort = () => fail(tx.error ?? new DOMException('The transaction aborted.', 'AbortError'))
    tx.onerror = (event) => {
      event.preventDefault()
      fail(tx.error ?? new DOMException('The transaction failed.', 'UnknownError'))
    }
  })
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(
        new StorageError(
          'unavailable',
          'IndexedDB is not available in this browser. Records cannot be read or saved here.',
        ),
      )
      return
    }
    let request: IDBOpenDBRequest
    try {
      request = indexedDB.open(DATABASE_NAME, SCHEMA_VERSION)
    } catch (error) {
      reject(toStorageError(error))
      return
    }
    let settled = false
    const fail = (error: unknown) => {
      if (settled) return
      settled = true
      reject(error instanceof StorageError ? error : toStorageError(error))
    }
    const ok = (db: IDBDatabase) => {
      if (settled) return
      settled = true
      db.onversionchange = () => {
        db.close()
      }
      resolve(db)
    }
    request.onupgradeneeded = (event) => {
      const versionEvent = event as IDBVersionChangeEvent
      try {
        applyMigrations(
          idbSchemaBuilder(request.result),
          versionEvent.oldVersion,
          versionEvent.newVersion ?? SCHEMA_VERSION,
        )
      } catch (error) {
        request.transaction?.abort()
        fail(error)
      }
    }
    request.onsuccess = () => ok(request.result)
    request.onerror = () => fail(request.error ?? new DOMException('The database could not be opened.', 'UnknownError'))
    request.onblocked = () => {
      fail(
        new StorageError(
          'blocked',
          'Another tab is holding the aquarium database. Close it and try again. Records were not changed.',
        ),
      )
    }
  })
}

function readRaw(db: IDBDatabase): Promise<RawDump> {
  const tx = db.transaction([...STORE_NAMES], 'readonly')
  const metaRequest = tx.objectStore('meta').get('database')
  const preferencesRequest = tx.objectStore('preferences').get('preferences')
  const tanksRequest = tx.objectStore('tanks').getAll()
  const livestockRequest = tx.objectStore('livestock').getAll()
  const waterTestsRequest = tx.objectStore('waterTests').getAll()
  const careLogsRequest = tx.objectStore('careLogs').getAll()
  const speciesRequest = tx.objectStore('species').getAll()
  const proposalsRequest = tx.objectStore('proposals').getAll()
  const photosRequest = tx.objectStore('photos').getAll()
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => {
      resolve({
        meta: metaRequest.result as unknown,
        preferences: preferencesRequest.result as unknown,
        tanks: asArray(tanksRequest.result),
        livestock: asArray(livestockRequest.result),
        waterTests: asArray(waterTestsRequest.result),
        careLogs: asArray(careLogsRequest.result),
        species: asArray(speciesRequest.result),
        proposals: asArray(proposalsRequest.result),
        photos: asArray(photosRequest.result),
      })
    }
    tx.onerror = (event) => {
      event.preventDefault()
      reject(toStorageError(tx.error))
    }
    tx.onabort = () => reject(toStorageError(tx.error ?? new DOMException('The read was aborted.', 'AbortError')))
  })
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function takeRows<T>(
  rows: unknown[],
  label: string,
  read: (input: unknown, path: string, ctx: ReadContext) => T | null,
  issues: string[],
): T[] {
  const kept: T[] = []
  rows.forEach((row, index) => {
    const path = `${label}[${index}]`
    const ctx = createReadContext()
    const value = read(row, path, ctx)
    if (value && ctx.errors.length === 0) kept.push(value)
    else {
      issues.push(
        `${path} could not be read and is not shown. ${ctx.errors[0] ?? 'The record was left unchanged.'}`,
      )
    }
  })
  return kept
}

function isMeta(value: unknown): value is DatabaseMeta {
  if (!isRecord(value)) return false
  return value.id === 'database' && typeof value.createdAt === 'string' && parseInstant(value.createdAt) !== null
}

export function snapshotFromDump(raw: RawDump): AquariumSnapshot {
  const issues: string[] = []
  let preferences = defaultPreferences(new Date().toISOString())
  let preferencesReadable = false
  if (raw.preferences === undefined) {
    issues.push(
      'Settings were missing from the database. Times are shown in Africa/Johannesburg for display only until you save a timezone.',
    )
  } else {
    const ctx = createReadContext()
    const parsed = readPreferences(raw.preferences, 'preferences', ctx)
    if (parsed && ctx.errors.length === 0) {
      preferences = parsed
      preferencesReadable = true
    } else {
      issues.push(
        'Saved settings could not be read. Times are shown in Africa/Johannesburg for display only, and the stored settings were not overwritten.',
      )
    }
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    preferences,
    preferencesReadable,
    tanks: takeRows(raw.tanks, 'tanks', readTank, issues),
    livestock: takeRows(raw.livestock, 'livestock', readLivestock, issues),
    waterTests: takeRows(raw.waterTests, 'waterTests', readWaterTest, issues),
    careLogs: takeRows(raw.careLogs, 'careLogs', readCareLog, issues),
    species: takeRows(raw.species, 'species', readSpecies, issues),
    proposals: takeRows(raw.proposals, 'proposals', readProposal, issues),
    photos: takeRows(raw.photos, 'photos', readStoredPhoto, issues),
    issues,
  }
}

async function readSnapshot(db: IDBDatabase): Promise<AquariumSnapshot> {
  return snapshotFromDump(await readRaw(db))
}

async function ensureDefaults(db: IDBDatabase): Promise<void> {
  const raw = await readRaw(db)
  const missingMeta = raw.meta === undefined
  const missingPreferences = raw.preferences === undefined
  if (!missingMeta && !missingPreferences) return
  const now = new Date().toISOString()
  const tx = db.transaction(['meta', 'preferences'], 'readwrite')
  if (missingMeta) {
    const meta: DatabaseMeta = {
      id: 'database',
      recordKind: 'meta',
      schemaVersion: SCHEMA_VERSION,
      createdAt: now,
      updatedAt: now,
    }
    tx.objectStore('meta').put(meta)
  }
  if (missingPreferences) tx.objectStore('preferences').put(defaultPreferences(now))
  await transactionDone(tx)
}

async function putRecord(db: IDBDatabase, store: StoreName, record: { id: string }): Promise<void> {
  const tx = db.transaction([store], 'readwrite')
  tx.objectStore(store).put(record)
  await transactionDone(tx)
}

async function saveTimeZone(db: IDBDatabase, timeZone: string): Promise<AquariumSnapshot> {
  if (!isValidTimeZone(timeZone)) {
    throw new StorageError('failed', 'That timezone is not recognized. The saved timezone was not changed.')
  }
  const now = new Date().toISOString()
  const next: Preferences = {
    recordKind: 'preferences',
    id: 'preferences',
    volumeUnit: 'L',
    lengthUnit: 'cm',
    temperatureUnit: 'C',
    timeZone,
    updatedAt: now,
  }
  try {
    await putRecord(db, 'preferences', next)
  } catch (error) {
    const storageError = toStorageError(error)
    throw new StorageError(storageError.code, 'The timezone was not saved. The previous setting is unchanged.')
  }
  try {
    return await readSnapshot(db)
  } catch {
    throw new StorageError(
      'failed',
      'The timezone was written, but reading it back failed. Reload before relying on this page.',
      true,
    )
  }
}

async function replaceDatabase(
  db: IDBDatabase,
  backup: Awaited<ReturnType<typeof createBackup>>,
  photos: AquariumSnapshot['photos'],
  createdAt: string,
  updatedAt: string,
): Promise<void> {
  const names: StoreName[] = [
    'preferences',
    'tanks',
    'livestock',
    'waterTests',
    'careLogs',
    'species',
    'proposals',
    'photos',
    'meta',
  ]
  const tx = db.transaction(names, 'readwrite')
  const preferencesStore = tx.objectStore('preferences')
  preferencesStore.clear()
  preferencesStore.put(backup.preferences)
  const rows: Record<string, unknown[]> = {
    tanks: backup.collections.tanks,
    livestock: backup.collections.livestock,
    waterTests: backup.collections.waterTests,
    careLogs: backup.collections.careLogs,
    species: backup.collections.species,
    proposals: backup.collections.proposals,
    photos,
  }
  for (const name of ['tanks', 'livestock', 'waterTests', 'careLogs', 'species', 'proposals', 'photos'] as const) {
    const store = tx.objectStore(name)
    store.clear()
    for (const record of rows[name] ?? []) store.put(record)
  }
  const meta: DatabaseMeta = {
    id: 'database',
    recordKind: 'meta',
    schemaVersion: SCHEMA_VERSION,
    createdAt,
    updatedAt,
  }
  tx.objectStore('meta').put(meta)
  await transactionDone(tx)
}

async function restoreBackup(db: IDBDatabase, input: unknown, acknowledgement: string): Promise<AquariumSnapshot> {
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
  let photos: AquariumSnapshot['photos']
  try {
    photos = photosFromBackup(parsed.backup.collections.photos)
  } catch {
    throw new StorageError('invalid-backup', 'Records were not changed. A photo in the backup could not be read.')
  }
  const now = new Date().toISOString()
  let createdAt = now
  try {
    const raw = await readRaw(db)
    if (isMeta(raw.meta) && raw.meta.createdAt) createdAt = parseInstant(raw.meta.createdAt) ?? now
  } catch {
    createdAt = now
  }
  try {
    await replaceDatabase(db, parsed.backup, photos, createdAt, now)
  } catch (error) {
    const storageError = toStorageError(error)
    if (storageError.code === 'quota') {
      throw new StorageError(
        'quota',
        'This browser ran out of space. The restore was rolled back, and the records already stored were not replaced.',
      )
    }
    throw new StorageError(storageError.code, 'The restore did not finish. Records were not replaced.')
  }
  try {
    return await readSnapshot(db)
  } catch {
    throw new StorageError(
      'failed',
      'The restore was written, but reading it back failed. Reload before relying on this page.',
      true,
    )
  }
}

export async function createIndexedDbStore(): Promise<TankkeeperStore> {
  const db = await openDatabase()
  try {
    await ensureDefaults(db)
  } catch (error) {
    db.close()
    throw toStorageError(error)
  }
  return {
    load: () => readSnapshot(db),
    saveTimeZone: (timeZone) => saveTimeZone(db, timeZone),
    exportBackup: async () => createBackup(await readSnapshot(db)),
    restoreBackup: (input, acknowledgement) => restoreBackup(db, input, acknowledgement),
    close: () => {
      db.close()
    },
  }
}
