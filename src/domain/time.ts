export const DEFAULT_TIME_ZONE = 'Africa/Johannesburg'

const INSTANT =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/

export function isValidTimeZone(timeZone: string): boolean {
  if (timeZone.trim() === '') return false
  try {
    new Intl.DateTimeFormat('en-ZA', { timeZone }).format(new Date())
    return true
  } catch {
    return false
  }
}

export function parseInstant(value: string): string | null {
  if (!INSTANT.test(value)) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString()
}

export function parseCalendarDate(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }
  return value
}

export function formatTimestamp(iso: string, timeZone: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Unknown time'
  const zone = isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE
  return new Intl.DateTimeFormat('en-ZA', {
    timeZone: zone,
    dateStyle: 'medium',
    timeStyle: 'short',
    hourCycle: 'h23',
  }).format(date)
}

export function formatCalendarDate(value: string | null): string {
  if (value === null) return 'Not recorded'
  const parsed = parseCalendarDate(value)
  if (!parsed) return 'Not recorded'
  return new Intl.DateTimeFormat('en-ZA', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${parsed}T00:00:00Z`))
}

export function backupFilename(exportedAt: string, timeZone: string): string {
  const date = new Date(exportedAt)
  if (Number.isNaN(date.getTime())) return 'tankkeeper-backup.json'
  const zone = isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '00'
  return `tankkeeper-backup-${pick('year')}${pick('month')}${pick('day')}-${pick('hour')}${pick('minute')}.json`
}

export function timeZoneOptions(selected: string): string[] {
  const supported =
    typeof Intl.supportedValuesOf === 'function'
      ? Intl.supportedValuesOf('timeZone')
      : [DEFAULT_TIME_ZONE, 'UTC']
  const unique = new Set<string>(supported)
  unique.add(DEFAULT_TIME_ZONE)
  unique.add('UTC')
  if (selected !== '') unique.add(selected)
  const rest = [...unique]
    .filter((zone) => zone !== DEFAULT_TIME_ZONE && zone !== 'UTC')
    .sort((a, b) => a.localeCompare(b))
  return [DEFAULT_TIME_ZONE, 'UTC', ...rest]
}
