import { describe, expect, it } from 'vitest'
import {
  backupFilename,
  formatCalendarDate,
  formatTimestamp,
  parseInstant,
  timeZoneOptions,
} from './time.ts'

describe('time display', () => {
  it('shows an instant in Africa/Johannesburg without moving the stored value', () => {
    expect(formatTimestamp('2024-06-15T22:30:00.000Z', 'Africa/Johannesburg')).toBe('16 Jun 2024, 00:30')
    expect(formatTimestamp('2024-06-15T22:30:00.000Z', 'UTC')).toBe('15 Jun 2024, 22:30')
  })

  it('keeps a calendar date on that day', () => {
    expect(formatCalendarDate('2024-01-05')).toBe('05 Jan 2024')
    expect(formatCalendarDate(null)).toBe('Not recorded')
  })

  it('rejects a timestamp that has no timezone', () => {
    expect(parseInstant('2024-06-15T22:30:00')).toBeNull()
    expect(parseInstant('2024-06-15')).toBeNull()
    expect(parseInstant('2024-06-16T00:30:00+02:00')).toBe('2024-06-15T22:30:00.000Z')
  })

  it('names backup files in the display timezone', () => {
    expect(backupFilename('2024-06-15T22:30:00.000Z', 'Africa/Johannesburg')).toBe(
      'tankkeeper-backup-20240616-0030.json',
    )
  })

  it('pins Johannesburg and UTC even when a platform list omits UTC', () => {
    const zones = timeZoneOptions('UTC')
    expect(zones[0]).toBe('Africa/Johannesburg')
    expect(zones[1]).toBe('UTC')
    expect(zones.filter((zone) => zone === 'UTC')).toHaveLength(1)
    expect(timeZoneOptions('Not/AZone')).toContain('Not/AZone')
  })
})
