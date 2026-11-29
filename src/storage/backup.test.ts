import { describe, expect, it } from 'vitest'
import type { CareLog, Livestock, StockingProposal, Tank } from '../domain/types.ts'
import { buildImportPreview, createBackup, parseBackup } from './backup.ts'
import { createMemoryStore } from './memory.ts'
import { RESTORE_ACKNOWLEDGEMENT } from './store.ts'
import { snapshotFromDump } from './indexeddb.ts'

const NOW = '2024-06-15T12:00:00.000Z'

function tank(partial: Partial<Tank> = {}): Tank {
  return {
    recordKind: 'tank',
    id: 'tank-1',
    name: 'Desk',
    volumeLitres: 40,
    lengthCm: 30,
    widthCm: 30,
    heightCm: 30,
    waterType: 'fresh',
    startedOn: '2024-01-05',
    notes: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...partial,
  }
}

function livestock(partial: Partial<Livestock> = {}): Livestock {
  return {
    recordKind: 'livestock',
    id: 'fish-1',
    name: 'Ember tetras',
    speciesId: null,
    speciesName: 'Ember tetra',
    tankId: 'tank-1',
    count: 8,
    status: 'present',
    acquiredOn: null,
    notes: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...partial,
  }
}

function care(partial: Partial<CareLog> = {}): CareLog {
  return {
    recordKind: 'care-log',
    origin: 'observation',
    id: 'care-1',
    tankId: 'tank-1',
    livestockId: null,
    occurredAt: NOW,
    kind: 'water-change',
    notes: 'Changed a bucket.',
    createdAt: NOW,
    updatedAt: NOW,
    ...partial,
  }
}

function proposal(partial: Partial<StockingProposal> = {}): StockingProposal {
  return {
    recordKind: 'proposal',
    id: 'plan-1',
    title: 'A school of rummynose',
    speciesId: null,
    speciesName: 'Rummynose tetra',
    tankId: 'tank-1',
    proposedCount: 10,
    status: 'idea',
    notes: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...partial,
  }
}

async function rawBackup(seed?: Parameters<typeof createMemoryStore>[0]) {
  const backup = await createMemoryStore(seed).exportBackup()
  return structuredClone(backup) as unknown as Record<string, unknown>
}

describe('backup validation', () => {
  it('rejects a file that is not a backup without a pile of missing fields', () => {
    const parsed = parseBackup({ hello: 'no' })
    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.errors).toEqual(['This file is not a Tankkeeper backup. Nothing was changed.'])
    expect(parsed.warnings).toEqual([])
  })

  it('leaves a missing volume unknown instead of zero', async () => {
    const raw = await rawBackup({ tanks: [tank()] })
    const tanks = (raw.collections as { tanks: Array<Record<string, unknown>> }).tanks
    delete tanks[0]?.volumeLitres
    const parsed = parseBackup(raw)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.backup.collections.tanks[0]?.volumeLitres).toBeNull()
    expect(JSON.stringify(parsed.backup.collections.tanks[0])).toContain('"volumeLitres":null')
    expect(JSON.stringify(parsed.backup.collections.tanks[0])).not.toContain('"volumeLitres":0')
    expect(parsed.warnings.some((warning) => warning.includes('not stored as zero'))).toBe(true)
  })

  it('keeps an explicit null and a real zero distinct', async () => {
    const raw = await rawBackup({ tanks: [tank({ volumeLitres: null })] })
    const parsed = parseBackup(raw)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.backup.collections.tanks[0]?.volumeLitres).toBeNull()
    expect(parsed.warnings.some((warning) => warning.includes('missing'))).toBe(false)

    const zero = await rawBackup({ tanks: [tank({ volumeLitres: 0 })] })
    const zeroParsed = parseBackup(zero)
    expect(zeroParsed.ok).toBe(true)
    if (!zeroParsed.ok) return
    expect(zeroParsed.backup.collections.tanks[0]?.volumeLitres).toBe(0)
  })

  it('does not coerce a numeric string', async () => {
    const raw = await rawBackup({ tanks: [tank()] })
    const tanks = (raw.collections as { tanks: Array<Record<string, unknown>> }).tanks
    tanks[0]!.volumeLitres = '0'
    const parsed = parseBackup(raw)
    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.errors.join(' ')).toMatch(/not converted/)
  })

  it('refuses a missing collection instead of treating it as empty', async () => {
    const raw = await rawBackup({ tanks: [tank()], livestock: [livestock()] })
    delete (raw.collections as Record<string, unknown>).livestock
    const parsed = parseBackup(raw)
    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.errors.join(' ')).toMatch(/not treated as empty/)
  })

  it('keeps livestock and proposals in their own collections', async () => {
    const raw = await rawBackup({ livestock: [livestock()], proposals: [proposal()] })
    const collections = raw.collections as { livestock: unknown[]; proposals: unknown[] }
    collections.proposals = collections.livestock
    collections.livestock = []
    const parsed = parseBackup(raw)
    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.errors.join(' ')).toMatch(/proposal/)
  })

  it('rejects reference text filed as a care observation', async () => {
    const raw = await rawBackup({ careLogs: [care()] })
    const logs = (raw.collections as { careLogs: Array<Record<string, unknown>> }).careLogs
    logs[0]!.origin = 'reference'
    const parsed = parseBackup(raw)
    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.errors.join(' ')).toMatch(/species library/)
  })

  it('does not assume a missing livestock status means present', async () => {
    const raw = await rawBackup({ livestock: [livestock()] })
    const animals = (raw.collections as { livestock: Array<Record<string, unknown>> }).livestock
    delete animals[0]?.status
    const parsed = parseBackup(raw)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.backup.collections.livestock[0]?.status).toBeNull()
    expect(parsed.warnings.join(' ')).toMatch(/not marked present/)
  })

  it('drops an unknown health score and says so before any restore', async () => {
    const raw = await rawBackup({ tanks: [tank()] })
    const tanks = (raw.collections as { tanks: Array<Record<string, unknown>> }).tanks
    tanks[0]!.healthScore = 100
    const parsed = parseBackup(raw)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect('healthScore' in parsed.backup.collections.tanks[0]!).toBe(false)
    expect(parsed.warnings.join(' ')).toMatch(/healthScore/)
    const preview = buildImportPreview(null, parsed)
    expect(preview.counts.every((row) => row.current === null)).toBe(true)
    expect(preview.warnings.join(' ')).not.toMatch(/were replaced/)
  })

  it('previews a wipe without performing it', async () => {
    const current = await createMemoryStore({ tanks: [tank()] }).load()
    const incoming = parseBackup(await rawBackup())
    const preview = buildImportPreview(current, incoming)
    expect(preview.ok).toBe(true)
    expect(preview.counts.find((row) => row.key === 'tanks')).toMatchObject({ current: 1, incoming: 0 })
    expect(preview.warnings.join(' ')).toMatch(/does not merge/)
    expect(preview.warnings.join(' ')).toMatch(/remove the 1/)
  })

  it('normalizes an offset timestamp and rejects a date-only test', async () => {
    const raw = await rawBackup()
    raw.exportedAt = '2024-06-16T00:30:00+02:00'
    const parsed = parseBackup(raw)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.backup.exportedAt).toBe('2024-06-15T22:30:00.000Z')

    const withTest = await rawBackup({
      waterTests: [
        {
          recordKind: 'water-test',
          id: 'test-1',
          tankId: null,
          testedAt: '2024-06-15',
          temperatureC: null,
          ph: 0,
          ammoniaMgL: null,
          nitriteMgL: null,
          nitrateMgL: null,
          gh: null,
          kh: null,
          salinityPpt: null,
          notes: null,
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
    })
    const rejected = parseBackup(withTest)
    expect(rejected.ok).toBe(false)
  })
})

describe('stored rows', () => {
  it('hides a corrupt tank instead of showing zero', () => {
    const snapshot = snapshotFromDump({
      meta: undefined,
      preferences: undefined,
      tanks: [tank({ volumeLitres: '0' as unknown as number })],
      livestock: [],
      waterTests: [],
      careLogs: [],
      species: [],
      proposals: [],
      photos: [],
    })
    expect(snapshot.tanks).toEqual([])
    expect(snapshot.issues.join(' ')).toMatch(/not converted/)
    expect(snapshot.preferences.timeZone).toBe('Africa/Johannesburg')
    expect(snapshot.preferencesReadable).toBe(false)
  })
})

describe('memory restore', () => {
  it('refuses to replace records without the explicit acknowledgement', async () => {
    const store = createMemoryStore({ tanks: [tank()] })
    const empty = await createBackup(await createMemoryStore().load(), NOW)
    await expect(store.restoreBackup(empty, 'yes')).rejects.toThrow(/not changed/)
    expect((await store.load()).tanks).toHaveLength(1)
    const replaced = await store.restoreBackup(empty, RESTORE_ACKNOWLEDGEMENT)
    expect(replaced.tanks).toHaveLength(0)
    expect((await store.load()).tanks).toHaveLength(0)
  })

  it('replaces records instead of merging them', async () => {
    const store = createMemoryStore({ tanks: [tank({ id: 'keep', name: 'Old' })] })
    const incoming = await createMemoryStore({
      tanks: [tank({ id: 'next', name: 'New', volumeLitres: null })],
    }).exportBackup()
    const next = await store.restoreBackup(incoming, RESTORE_ACKNOWLEDGEMENT)
    expect(next.tanks.map((item) => item.name)).toEqual(['New'])
    expect(next.tanks[0]?.volumeLitres).toBeNull()
  })

  it('does not create a backup while a record is unreadable', async () => {
    const store = createMemoryStore({ issues: ['tanks[0] could not be read and is not shown.'] })
    await expect(store.exportBackup()).rejects.toThrow(/No file was created/)
  })
})
