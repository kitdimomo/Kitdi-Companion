import { DEFAULT_TIME_ZONE } from './time.ts'
import type { Preferences } from './types.ts'

export function defaultPreferences(updatedAt: string): Preferences {
  return {
    recordKind: 'preferences',
    id: 'preferences',
    volumeUnit: 'L',
    lengthUnit: 'cm',
    temperatureUnit: 'C',
    timeZone: DEFAULT_TIME_ZONE,
    updatedAt,
  }
}
