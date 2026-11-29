import { createContext } from 'react'
import type { AquariumSnapshot } from '../domain/types.ts'
import type { StorageError } from '../storage/errors.ts'
import type { TankkeeperStore } from '../storage/store.ts'

export type DatabaseState =
  | { status: 'loading' }
  | { status: 'ready'; store: TankkeeperStore; snapshot: AquariumSnapshot }
  | { status: 'failed'; error: StorageError }

export interface DatabaseController {
  state: DatabaseState
  retry: () => void
  replaceSnapshot: (snapshot: AquariumSnapshot) => void
}

export const DatabaseContext = createContext<DatabaseController | null>(null)
