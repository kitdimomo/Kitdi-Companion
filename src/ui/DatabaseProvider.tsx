import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { toStorageError } from '../storage/errors.ts'
import { openTankkeeperStore, retryTankkeeperStore } from '../storage/open.ts'
import type { AquariumSnapshot } from '../domain/types.ts'
import { DatabaseContext, type DatabaseState } from './database-context.ts'

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DatabaseState>({ status: 'loading' })

  useEffect(() => {
    let live = true
    openTankkeeperStore()
      .then(async (store) => {
        const snapshot = await store.load()
        if (!live) return
        setState({ status: 'ready', store, snapshot })
      })
      .catch((error: unknown) => {
        if (!live) return
        setState({ status: 'failed', error: toStorageError(error) })
      })
    return () => {
      live = false
    }
  }, [])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    retryTankkeeperStore()
      .then(async (store) => {
        const snapshot = await store.load()
        setState({ status: 'ready', store, snapshot })
      })
      .catch((error: unknown) => {
        setState({ status: 'failed', error: toStorageError(error) })
      })
  }, [])

  const replaceSnapshot = useCallback((snapshot: AquariumSnapshot) => {
    setState((current) => (current.status === 'ready' ? { ...current, snapshot } : current))
  }, [])

  const value = useMemo(
    () => ({ state, retry, replaceSnapshot }),
    [state, retry, replaceSnapshot],
  )

  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>
}
