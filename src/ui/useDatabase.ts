import { useContext } from 'react'
import { DatabaseContext } from './database-context.ts'

export function useDatabase() {
  const value = useContext(DatabaseContext)
  if (!value) throw new Error('Tankkeeper storage is not available in this view.')
  return value
}
