import { describe, expect, it } from 'vitest'
import {
  LATEST_TEST_LABEL,
  OBSERVATION_LABEL,
  PROPOSAL_LABEL,
  REFERENCE_LABEL,
  countPresentAnimals,
  latestRecordedTest,
  livestockGroups,
  presentAnimalSentence,
} from './present.ts'
import type { Livestock, WaterTest } from './types.ts'

const animal = (partial: Partial<Livestock>): Livestock => ({
  recordKind: 'livestock',
  id: partial.id ?? 'fish-1',
  name: 'Group',
  speciesId: null,
  speciesName: null,
  tankId: null,
  count: null,
  status: 'present',
  acquiredOn: null,
  notes: null,
  createdAt: '2024-06-15T12:00:00.000Z',
  updatedAt: '2024-06-15T12:00:00.000Z',
  ...partial,
})

const test = (partial: Partial<WaterTest>): WaterTest => ({
  recordKind: 'water-test',
  id: partial.id ?? 'test-1',
  tankId: 'tank-1',
  testedAt: '2024-06-15T12:00:00.000Z',
  temperatureC: null,
  ph: null,
  ammoniaMgL: null,
  nitriteMgL: null,
  nitrateMgL: null,
  gh: null,
  kh: null,
  salinityPpt: null,
  notes: null,
  createdAt: '2024-06-15T12:00:00.000Z',
  updatedAt: '2024-06-15T12:00:00.000Z',
  ...partial,
})

describe('livestock and tests stay in their roles', () => {
  it('does not total animals when a count is missing', () => {
    const summary = countPresentAnimals([
      animal({ id: 'a', count: 4 }),
      animal({ id: 'b', count: null }),
    ])
    const sentence = presentAnimalSentence(summary)
    expect(summary).toEqual({ kind: 'incomplete', entries: 2, total: null, unknownEntries: 1 })
    expect(sentence).not.toMatch(/totaling/)
    expect(sentence).not.toContain('4')
  })

  it('keeps a recorded zero as a complete total', () => {
    expect(countPresentAnimals([animal({ count: 0 })])).toMatchObject({ kind: 'complete', total: 0 })
  })

  it('does not treat removed animals or unknown status as present', () => {
    const groups = livestockGroups([
      animal({ id: 'here', status: 'present' }),
      animal({ id: 'gone', status: 'removed' }),
      animal({ id: 'unsure', status: null }),
    ])
    expect(groups.present.map((item) => item.id)).toEqual(['here'])
    expect(groups.removed.map((item) => item.id)).toEqual(['gone'])
    expect(groups.unknownStatus.map((item) => item.id)).toEqual(['unsure'])
  })

  it('returns the newest stored test rather than a current reading', () => {
    const latest = latestRecordedTest(
      [
        test({ id: 'older', testedAt: '2024-06-01T00:00:00.000Z', ammoniaMgL: 0 }),
        test({ id: 'newer', testedAt: '2024-06-20T00:00:00.000Z', ammoniaMgL: null }),
        test({ id: 'other', tankId: 'tank-2', testedAt: '2024-07-01T00:00:00.000Z', ammoniaMgL: 5 }),
      ],
      'tank-1',
    )
    expect(latest?.id).toBe('newer')
    expect(latest?.recordKind).toBe('water-test')
    expect(latest?.ammoniaMgL).toBeNull()
    expect(LATEST_TEST_LABEL).toBe('Latest recorded test')
    expect(OBSERVATION_LABEL).not.toBe(REFERENCE_LABEL)
    expect(PROPOSAL_LABEL.toLowerCase()).toContain('not livestock')
  })
})
