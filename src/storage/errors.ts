export type StorageFailureCode =
  | 'unavailable'
  | 'blocked'
  | 'quota'
  | 'aborted'
  | 'invalid-backup'
  | 'refused'
  | 'failed'

export class StorageError extends Error {
  readonly code: StorageFailureCode
  readonly persisted: boolean

  constructor(code: StorageFailureCode, message: string, persisted = false) {
    super(message)
    this.name = 'StorageError'
    this.code = code
    this.persisted = persisted
  }
}

export function toStorageError(error: unknown): StorageError {
  if (error instanceof StorageError) return error
  return describeDomException(error)
}

export function describeDomException(error: unknown): StorageError {
  const name = error instanceof DOMException ? error.name : error instanceof Error ? error.name : ''
  if (name === 'QuotaExceededError') {
    return new StorageError(
      'quota',
      'This browser ran out of space for the aquarium database. Nothing new was saved.',
    )
  }
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return new StorageError(
      'unavailable',
      'This browser blocked IndexedDB. Records cannot be read or saved here.',
    )
  }
  if (name === 'AbortError') {
    return new StorageError(
      'aborted',
      'The database operation was aborted before it finished. Nothing new was saved.',
    )
  }
  if (name === 'VersionError' || name === 'InvalidStateError') {
    return new StorageError(
      'blocked',
      'The aquarium database could not be opened. Records were not changed.',
    )
  }
  return new StorageError(
    'failed',
    'The aquarium database could not finish the operation. Nothing new was saved.',
  )
}
