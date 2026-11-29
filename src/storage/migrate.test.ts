import { describe, expect, it } from 'vitest'
import { SCHEMA_VERSION, STORE_NAMES, applyMigrations, type SchemaBuilder, type StoreName } from './schema.ts'

function builder(): SchemaBuilder & { created: string[] } {
  const created: string[] = []
  return {
    created,
    hasStore(name: string) {
      return created.includes(name)
    },
    createStore(name: StoreName) {
      created.push(name)
    },
  }
}

describe('schema migrations', () => {
  it('creates version 1 once and refuses a version that has no step', () => {
    const schema = builder()
    applyMigrations(schema, 0, 1)
    expect(schema.created).toEqual([...STORE_NAMES])
    applyMigrations(schema, 1, 1)
    expect(schema.created).toEqual([...STORE_NAMES])
    expect(SCHEMA_VERSION).toBe(1)
    expect(() => applyMigrations(schema, 0, 2)).toThrow(/schema version 2/)
  })
})
