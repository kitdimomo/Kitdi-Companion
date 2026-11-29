import { createIndexedDbStore } from './indexeddb.ts'
import type { TankkeeperStore } from './store.ts'

let pending: Promise<TankkeeperStore> | null = null

export function openTankkeeperStore(): Promise<TankkeeperStore> {
  if (!pending) {
    pending = createIndexedDbStore().catch((error: unknown) => {
      pending = null
      throw error
    })
  }
  return pending
}

export async function retryTankkeeperStore(): Promise<TankkeeperStore> {
  if (pending) {
    try {
      const store = await pending
      store.close()
    } catch {
      // The previous attempt failed before a store existed.
    }
  }
  pending = null
  return openTankkeeperStore()
}
