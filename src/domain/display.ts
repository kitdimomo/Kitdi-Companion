import type { Preferences, Species, Tank, WaterTest } from './types.ts'

export const NOT_RECORDED = 'Not recorded'

const numberFormat = new Intl.NumberFormat('en-ZA', { maximumFractionDigits: 4 })

export function formatMeasure(value: number | null, unit: string): string {
  if (value === null) return NOT_RECORDED
  return `${numberFormat.format(value)} ${unit}`
}

export function formatPlainNumber(value: number | null): string {
  if (value === null) return NOT_RECORDED
  return numberFormat.format(value)
}

export function formatCount(value: number | null): string {
  if (value === null) return NOT_RECORDED
  return new Intl.NumberFormat('en-ZA', { maximumFractionDigits: 0 }).format(value)
}

export function temperatureUnit(unit: Preferences['temperatureUnit']): string {
  return unit === 'C' ? '°C' : unit
}

export function waterTypeLabel(value: Tank['waterType']): string {
  if (value === 'fresh') return 'Freshwater'
  if (value === 'salt') return 'Saltwater'
  if (value === 'brackish') return 'Brackish'
  return NOT_RECORDED
}

export function livestockStatusLabel(value: 'present' | 'removed' | null): string {
  if (value === 'present') return 'Still in a tank'
  if (value === 'removed') return 'No longer kept'
  return NOT_RECORDED
}

export function proposalStatusLabel(value: 'idea' | 'planned' | 'declined' | null): string {
  if (value === 'idea') return 'Idea'
  if (value === 'planned') return 'Planned'
  if (value === 'declined') return 'Declined'
  return NOT_RECORDED
}

export function careKindLabel(
  value: 'water-change' | 'feeding' | 'maintenance' | 'observation' | 'dosing' | 'other' | null,
): string {
  if (value === 'water-change') return 'Water change'
  if (value === 'feeding') return 'Feeding'
  if (value === 'maintenance') return 'Maintenance'
  if (value === 'observation') return 'Observation'
  if (value === 'dosing') return 'Dosing'
  if (value === 'other') return 'Other'
  return NOT_RECORDED
}

export function dimensionSummary(tank: Tank): string {
  const parts: Array<[string, number | null]> = [
    ['Length', tank.lengthCm],
    ['Width', tank.widthCm],
    ['Height', tank.heightCm],
  ]
  if (parts.every(([, value]) => value === null)) return NOT_RECORDED
  return parts
    .map(([label, value]) =>
      value === null ? `${label} not recorded` : `${label} ${formatMeasure(value, 'cm')}`,
    )
    .join(', ')
}

export function temperatureRange(species: Species): string {
  if (species.temperatureMinC === null && species.temperatureMaxC === null) return NOT_RECORDED
  const minimum =
    species.temperatureMinC === null
      ? 'Minimum not recorded'
      : `Minimum ${formatMeasure(species.temperatureMinC, '°C')}`
  const maximum =
    species.temperatureMaxC === null
      ? 'maximum not recorded'
      : `maximum ${formatMeasure(species.temperatureMaxC, '°C')}`
  const range = `${minimum}, ${maximum}`
  if (
    species.temperatureMinC !== null &&
    species.temperatureMaxC !== null &&
    species.temperatureMinC > species.temperatureMaxC
  ) {
    return `${range}. The minimum is above the maximum, and both were kept as recorded.`
  }
  return range
}

export function waterRows(test: WaterTest): Array<{ label: string; value: string }> {
  return [
    { label: 'Temperature', value: formatMeasure(test.temperatureC, '°C') },
    { label: 'pH', value: formatPlainNumber(test.ph) },
    { label: 'Ammonia', value: formatMeasure(test.ammoniaMgL, 'mg/L') },
    { label: 'Nitrite', value: formatMeasure(test.nitriteMgL, 'mg/L') },
    { label: 'Nitrate', value: formatMeasure(test.nitrateMgL, 'mg/L') },
    { label: 'General hardness', value: formatPlainNumber(test.gh) },
    { label: 'Carbonate hardness', value: formatPlainNumber(test.kh) },
    { label: 'Salinity', value: formatMeasure(test.salinityPpt, 'ppt') },
  ]
}
