import { StorageError } from './errors.ts'

export const SCHEMA_VERSION = 1
export const BACKUP_FORMAT_VERSION = 1
export const APP_VERSION = '0.1.0'
export const DATABASE_NAME = 'tankkeeper'

export const STORE_NAMES = [
  'meta',
  'preferences',
  'tanks',
  'livestock',
  'waterTests',
  'careLogs',
  'species',
  'proposals',
  'photos',
] as const

export type StoreName = (typeof STORE_NAMES)[number]

export interface DatabaseMeta {
  id: 'database'
  recordKind: 'meta'
  schemaVersion: number
  createdAt: string
  updatedAt: string
}

export interface SchemaBuilder {
  hasStore(name: string): boolean
  createStore(name: StoreName): void
}

// Index 0 creates schema version 1. Append a function when the schema moves forward.
const steps: Array<(builder: SchemaBuilder) => void> = [
  function createVersionOneStores(builder) {
    for (const name of STORE_NAMES) {
      if (!builder.hasStore(name)) builder.createStore(name)
    }
  },
]

if (steps.length !== SCHEMA_VERSION) {
  throw new Error(`Schema version ${SCHEMA_VERSION} does not match ${steps.length} migration steps.`)
}

export function applyMigrations(builder: SchemaBuilder, fromVersion: number, toVersion: number): void {
  if (!Number.isInteger(fromVersion) || !Number.isInteger(toVersion) || fromVersion < 0 || toVersion < fromVersion) {
    throw new StorageError('failed', 'The database version could not be migrated. Records were not changed.')
  }
  if (toVersion > steps.length) {
    throw new StorageError(
      'failed',
      `No migration is defined for schema version ${toVersion}. Records were not changed.`,
    )
  }
  for (let version = fromVersion; version < toVersion; version += 1) {
    const step = steps[version]
    if (!step) {
      throw new StorageError(
        'failed',
        `Missing migration from version ${version} to ${version + 1}. Records were not changed.`,
      )
    }
    step(builder)
  }
}
