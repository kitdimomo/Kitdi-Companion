import { describe, expect, it } from 'vitest'
import { formatCount, formatMeasure, temperatureRange } from './display.ts'
import type { Species } from './types.ts'

const species = (partial: Partial<Species>): Species => ({
  recordKind: 'species',
  id: 'species-1',
  commonName: 'Neon tetra',
  scientificName: null,
  guidance: { origin: 'reference', text: null },
  temperatureMinC: null,
  temperatureMaxC: null,
  createdAt: '2024-06-15T12:00:00.000Z',
  updatedAt: '2024-06-15T12:00:00.000Z',
  ...partial,
})

describe('measurement display', () => {
  it('keeps a recorded zero and refuses to invent one', () => {
    expect(formatMeasure(null, 'L')).toBe('Not recorded')
    expect(formatMeasure(0, 'L')).toBe('0 L')
    expect(formatCount(null)).toBe('Not recorded')
    expect(formatCount(0)).toBe('0')
  })

  it('does not swap an inverted temperature range', () => {
    expect(temperatureRange(species({ temperatureMinC: 28, temperatureMaxC: 22 }))).toContain(
      'both were kept as recorded',
    )
    expect(temperatureRange(species({}))).toBe('Not recorded')
  })
})
