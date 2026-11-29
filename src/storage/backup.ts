import { DEFAULT_TIME_ZONE, isValidTimeZone, parseCalendarDate, parseInstant } from '../domain/time.ts'
import type {
  AquariumSnapshot,
  CareKind,
  CareLog,
  Livestock,
  LivestockStatus,
  PhotoBackup,
  Preferences,
  ProposalStatus,
  Species,
  StockingProposal,
  StoredPhoto,
  SubjectKind,
  Tank,
  WaterTest,
  WaterType,
} from '../domain/types.ts'
import {
  CARE_KINDS,
  LIVESTOCK_STATUSES,
  PROPOSAL_STATUSES,
  SUBJECT_KINDS,
  WATER_TYPES,
} from '../domain/types.ts'
import { base64ToBlob, base64ToBytes, blobToBase64 } from './codec.ts'
import { StorageError } from './errors.ts'
import { APP_VERSION, BACKUP_FORMAT_VERSION, SCHEMA_VERSION } from './schema.ts'

export interface TankkeeperBackup {
  format: 'tankkeeper-backup'
  formatVersion: 1
  schemaVersion: 1
  app: 'tankkeeper'
  appVersion: string
  exportedAt: string
  preferences: Preferences
  collections: {
    tanks: Tank[]
    livestock: Livestock[]
    waterTests: WaterTest[]
    careLogs: CareLog[]
    species: Species[]
    proposals: StockingProposal[]
    photos: PhotoBackup[]
  }
}

export type ParseResult =
  | { ok: true; backup: TankkeeperBackup; warnings: string[] }
  | { ok: false; errors: string[]; warnings: string[] }

export interface ImportPreview {
  ok: boolean
  errors: string[]
  warnings: string[]
  exportedAt: string | null
  formatVersion: number | null
  counts: Array<{ key: string; label: string; current: number | null; incoming: number | null }>
  timezoneChange: string | null
}

export interface ReadContext {
  errors: string[]
  absentMeasurements: number
  absentLivestockStatus: number
  absentWaterType: number
  absentProposalStatus: number
  absentCareKind: number
  unknownFields: string[]
}

type Read<T> = { ok: true; value: T } | { ok: false }

const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'] as const

const COLLECTION_FIELDS = [
  { key: 'tanks', label: 'Tanks' },
  { key: 'livestock', label: 'Livestock' },
  { key: 'waterTests', label: 'Water tests' },
  { key: 'careLogs', label: 'Care logs' },
  { key: 'species', label: 'Species' },
  { key: 'proposals', label: 'Proposals' },
  { key: 'photos', label: 'Photos' },
] as const

const TANK_FIELDS = [
  'recordKind',
  'id',
  'name',
  'volumeLitres',
  'lengthCm',
  'widthCm',
  'heightCm',
  'waterType',
  'startedOn',
  'notes',
  'createdAt',
  'updatedAt',
]
const LIVESTOCK_FIELDS = [
  'recordKind',
  'id',
  'name',
  'speciesId',
  'speciesName',
  'tankId',
  'count',
  'status',
  'acquiredOn',
  'notes',
  'createdAt',
  'updatedAt',
]
const TEST_FIELDS = [
  'recordKind',
  'id',
  'tankId',
  'testedAt',
  'temperatureC',
  'ph',
  'ammoniaMgL',
  'nitriteMgL',
  'nitrateMgL',
  'gh',
  'kh',
  'salinityPpt',
  'notes',
  'createdAt',
  'updatedAt',
]
const CARE_FIELDS = [
  'recordKind',
  'origin',
  'id',
  'tankId',
  'livestockId',
  'occurredAt',
  'kind',
  'notes',
  'createdAt',
  'updatedAt',
]
const SPECIES_FIELDS = [
  'recordKind',
  'id',
  'commonName',
  'scientificName',
  'guidance',
  'temperatureMinC',
  'temperatureMaxC',
  'createdAt',
  'updatedAt',
]
const PROPOSAL_FIELDS = [
  'recordKind',
  'id',
  'title',
  'speciesId',
  'speciesName',
  'tankId',
  'proposedCount',
  'status',
  'notes',
  'createdAt',
  'updatedAt',
]
const PHOTO_FIELDS = ['recordKind', 'id', 'subjectKind', 'subjectId', 'mediaType', 'createdAt', 'dataBase64']
const STORED_PHOTO_FIELDS = ['recordKind', 'id', 'subjectKind', 'subjectId', 'mediaType', 'createdAt', 'blob']
const PREFERENCE_FIELDS = [
  'recordKind',
  'id',
  'volumeUnit',
  'lengthUnit',
  'temperatureUnit',
  'timeZone',
  'updatedAt',
]

export function createReadContext(): ReadContext {
  return {
    errors: [],
    absentMeasurements: 0,
    absentLivestockStatus: 0,
    absentWaterType: 0,
    absentProposalStatus: 0,
    absentCareKind: 0,
    unknownFields: [],
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value)
}

function noteUnknown(source: Record<string, unknown>, fields: readonly string[], path: string, ctx: ReadContext) {
  for (const key of Object.keys(source)) {
    if (!fields.includes(key)) ctx.unknownFields.push(`${path}.${key}`)
  }
}

function readId(source: Record<string, unknown>, path: string, ctx: ReadContext): Read<string> {
  const value = source.id
  if (typeof value !== 'string' || value.trim() === '') {
    ctx.errors.push(`${path}.id must be text. An id was not invented.`)
    return { ok: false }
  }
  return { ok: true, value: value.trim() }
}

function readRequiredText(
  source: Record<string, unknown>,
  key: string,
  path: string,
  ctx: ReadContext,
): Read<string> {
  const value = source[key]
  if (typeof value !== 'string' || value.trim() === '') {
    ctx.errors.push(`${path}.${key} needs text.`)
    return { ok: false }
  }
  return { ok: true, value: value.trim() }
}

function readNullableText(
  source: Record<string, unknown>,
  key: string,
  path: string,
  ctx: ReadContext,
): Read<string | null> {
  if (!Object.prototype.hasOwnProperty.call(source, key) || source[key] === null) {
    return { ok: true, value: null }
  }
  if (typeof source[key] !== 'string') {
    ctx.errors.push(`${path}.${key} must be text or null.`)
    return { ok: false }
  }
  const trimmed = source[key].trim()
  return { ok: true, value: trimmed === '' ? null : trimmed }
}

function readRequiredChoice<T extends string>(
  source: Record<string, unknown>,
  key: string,
  path: string,
  ctx: ReadContext,
  allowed: readonly T[],
  message: string,
): Read<T> {
  if (isOneOf(allowed, source[key])) return { ok: true, value: source[key] }
  ctx.errors.push(message.startsWith(path) ? message : `${path}.${key}: ${message}`)
  return { ok: false }
}

function readNullableChoice<T extends string>(
  source: Record<string, unknown>,
  key: string,
  path: string,
  ctx: ReadContext,
  allowed: readonly T[],
  onAbsent: () => void,
  message: string,
): Read<T | null> {
  if (!Object.prototype.hasOwnProperty.call(source, key)) {
    onAbsent()
    return { ok: true, value: null }
  }
  if (source[key] === null) return { ok: true, value: null }
  if (isOneOf(allowed, source[key])) return { ok: true, value: source[key] }
  ctx.errors.push(message.startsWith(path) ? message : `${path}.${key}: ${message}`)
  return { ok: false }
}

function readMeasure(
  source: Record<string, unknown>,
  key: string,
  path: string,
  ctx: ReadContext,
  bounds?: { min?: number; max?: number },
): Read<number | null> {
  if (!Object.prototype.hasOwnProperty.call(source, key)) {
    ctx.absentMeasurements += 1
    return { ok: true, value: null }
  }
  const value = source[key]
  if (value === null) return { ok: true, value: null }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    ctx.errors.push(`${path}.${key} must be a number or null. It was not converted.`)
    return { ok: false }
  }
  if (bounds?.min !== undefined && value < bounds.min) {
    ctx.errors.push(`${path}.${key} cannot be below ${bounds.min}. The value was not changed.`)
    return { ok: false }
  }
  if (bounds?.max !== undefined && value > bounds.max) {
    ctx.errors.push(`${path}.${key} cannot be above ${bounds.max}. The value was not changed.`)
    return { ok: false }
  }
  return { ok: true, value }
}

function readWholeCount(
  source: Record<string, unknown>,
  key: string,
  path: string,
  ctx: ReadContext,
): Read<number | null> {
  const measured = readMeasure(source, key, path, ctx, { min: 0 })
  if (!measured.ok || measured.value === null) return measured
  if (!Number.isInteger(measured.value)) {
    ctx.errors.push(`${path}.${key} must be a whole number or null. It was not rounded.`)
    return { ok: false }
  }
  return measured
}

function readInstantField(
  source: Record<string, unknown>,
  key: string,
  path: string,
  ctx: ReadContext,
): Read<string> {
  const value = source[key]
  if (typeof value !== 'string') {
    ctx.errors.push(`${path}.${key} must be a UTC timestamp, for example 2024-06-15T22:30:00.000Z.`)
    return { ok: false }
  }
  const normalized = parseInstant(value)
  if (!normalized) {
    ctx.errors.push(`${path}.${key} must include a time and a timezone. A date alone is not stored as midnight.`)
    return { ok: false }
  }
  return { ok: true, value: normalized }
}

function readCalendarField(
  source: Record<string, unknown>,
  key: string,
  path: string,
  ctx: ReadContext,
): Read<string | null> {
  if (!Object.prototype.hasOwnProperty.call(source, key) || source[key] === null) {
    return { ok: true, value: null }
  }
  if (typeof source[key] !== 'string') {
    ctx.errors.push(`${path}.${key} must be a calendar date (YYYY-MM-DD) or null.`)
    return { ok: false }
  }
  const parsed = parseCalendarDate(source[key])
  if (!parsed) {
    ctx.errors.push(`${path}.${key} must be a real calendar date in the form YYYY-MM-DD, or null.`)
    return { ok: false }
  }
  return { ok: true, value: parsed }
}

function stamp(source: Record<string, unknown>, path: string, ctx: ReadContext) {
  return {
    createdAt: readInstantField(source, 'createdAt', path, ctx),
    updatedAt: readInstantField(source, 'updatedAt', path, ctx),
  }
}

export function readPreferences(input: unknown, path: string, ctx: ReadContext): Preferences | null {
  if (!isRecord(input)) {
    ctx.errors.push(`${path} must be an object.`)
    return null
  }
  noteUnknown(input, PREFERENCE_FIELDS, path, ctx)
  const recordKind = readRequiredChoice(
    input,
    'recordKind',
    path,
    ctx,
    ['preferences'] as const,
    `${path}.recordKind must be "preferences".`,
  )
  const id = readId(input, path, ctx)
  const volumeUnit = readRequiredChoice(
    input,
    'volumeUnit',
    path,
    ctx,
    ['L'] as const,
    `${path}.volumeUnit must be "L". This version does not convert other units.`,
  )
  const lengthUnit = readRequiredChoice(
    input,
    'lengthUnit',
    path,
    ctx,
    ['cm'] as const,
    `${path}.lengthUnit must be "cm". This version does not convert other units.`,
  )
  const temperatureUnit = readRequiredChoice(
    input,
    'temperatureUnit',
    path,
    ctx,
    ['C'] as const,
    `${path}.temperatureUnit must be "C". This version does not convert other units.`,
  )
  const updatedAt = readInstantField(input, 'updatedAt', path, ctx)
  const timeZoneValue = input.timeZone
  let timeZone: Read<string>
  if (typeof timeZoneValue !== 'string' || !isValidTimeZone(timeZoneValue)) {
    ctx.errors.push(`${path}.timeZone must be a real IANA timezone, such as ${DEFAULT_TIME_ZONE}.`)
    timeZone = { ok: false }
  } else {
    timeZone = { ok: true, value: timeZoneValue }
  }
  if (!recordKind.ok || !id.ok || !volumeUnit.ok || !lengthUnit.ok || !temperatureUnit.ok || !updatedAt.ok || !timeZone.ok) {
    return null
  }
  if (id.value !== 'preferences') {
    ctx.errors.push(`${path}.id must be "preferences".`)
    return null
  }
  return {
    recordKind: 'preferences',
    id: 'preferences',
    volumeUnit: volumeUnit.value,
    lengthUnit: lengthUnit.value,
    temperatureUnit: temperatureUnit.value,
    timeZone: timeZone.value,
    updatedAt: updatedAt.value,
  }
}

export function readTank(input: unknown, path: string, ctx: ReadContext): Tank | null {
  if (!isRecord(input)) {
    ctx.errors.push(`${path} must be an object.`)
    return null
  }
  noteUnknown(input, TANK_FIELDS, path, ctx)
  const recordKind = readRequiredChoice(
    input,
    'recordKind',
    path,
    ctx,
    ['tank'] as const,
    `${path}.recordKind must be "tank". Collections stay separate, and this record was not moved.`,
  )
  const id = readId(input, path, ctx)
  const name = readRequiredText(input, 'name', path, ctx)
  const volumeLitres = readMeasure(input, 'volumeLitres', path, ctx, { min: 0 })
  const lengthCm = readMeasure(input, 'lengthCm', path, ctx, { min: 0 })
  const widthCm = readMeasure(input, 'widthCm', path, ctx, { min: 0 })
  const heightCm = readMeasure(input, 'heightCm', path, ctx, { min: 0 })
  const waterType = readNullableChoice<WaterType>(
    input,
    'waterType',
    path,
    ctx,
    WATER_TYPES,
    () => {
      ctx.absentWaterType += 1
    },
    `${path}.waterType must be "fresh", "salt", "brackish", or null.`,
  )
  const startedOn = readCalendarField(input, 'startedOn', path, ctx)
  const notes = readNullableText(input, 'notes', path, ctx)
  const times = stamp(input, path, ctx)
  if (
    !recordKind.ok ||
    !id.ok ||
    !name.ok ||
    !volumeLitres.ok ||
    !lengthCm.ok ||
    !widthCm.ok ||
    !heightCm.ok ||
    !waterType.ok ||
    !startedOn.ok ||
    !notes.ok ||
    !times.createdAt.ok ||
    !times.updatedAt.ok
  ) {
    return null
  }
  return {
    recordKind: 'tank',
    id: id.value,
    name: name.value,
    volumeLitres: volumeLitres.value,
    lengthCm: lengthCm.value,
    widthCm: widthCm.value,
    heightCm: heightCm.value,
    waterType: waterType.value,
    startedOn: startedOn.value,
    notes: notes.value,
    createdAt: times.createdAt.value,
    updatedAt: times.updatedAt.value,
  }
}

export function readLivestock(input: unknown, path: string, ctx: ReadContext): Livestock | null {
  if (!isRecord(input)) {
    ctx.errors.push(`${path} must be an object.`)
    return null
  }
  noteUnknown(input, LIVESTOCK_FIELDS, path, ctx)
  const recordKind = readRequiredChoice(
    input,
    'recordKind',
    path,
    ctx,
    ['livestock'] as const,
    `${path}.recordKind must be "livestock". A proposal was not turned into an animal.`,
  )
  const id = readId(input, path, ctx)
  const name = readRequiredText(input, 'name', path, ctx)
  const speciesId = readNullableText(input, 'speciesId', path, ctx)
  const speciesName = readNullableText(input, 'speciesName', path, ctx)
  const tankId = readNullableText(input, 'tankId', path, ctx)
  const count = readWholeCount(input, 'count', path, ctx)
  const status = readNullableChoice<LivestockStatus>(
    input,
    'status',
    path,
    ctx,
    LIVESTOCK_STATUSES,
    () => {
      ctx.absentLivestockStatus += 1
    },
    `${path}.status must be "present", "removed", or null. It was not assumed to be present.`,
  )
  const acquiredOn = readCalendarField(input, 'acquiredOn', path, ctx)
  const notes = readNullableText(input, 'notes', path, ctx)
  const times = stamp(input, path, ctx)
  if (
    !recordKind.ok ||
    !id.ok ||
    !name.ok ||
    !speciesId.ok ||
    !speciesName.ok ||
    !tankId.ok ||
    !count.ok ||
    !status.ok ||
    !acquiredOn.ok ||
    !notes.ok ||
    !times.createdAt.ok ||
    !times.updatedAt.ok
  ) {
    return null
  }
  return {
    recordKind: 'livestock',
    id: id.value,
    name: name.value,
    speciesId: speciesId.value,
    speciesName: speciesName.value,
    tankId: tankId.value,
    count: count.value,
    status: status.value,
    acquiredOn: acquiredOn.value,
    notes: notes.value,
    createdAt: times.createdAt.value,
    updatedAt: times.updatedAt.value,
  }
}

export function readWaterTest(input: unknown, path: string, ctx: ReadContext): WaterTest | null {
  if (!isRecord(input)) {
    ctx.errors.push(`${path} must be an object.`)
    return null
  }
  noteUnknown(input, TEST_FIELDS, path, ctx)
  const recordKind = readRequiredChoice(
    input,
    'recordKind',
    path,
    ctx,
    ['water-test'] as const,
    `${path}.recordKind must be "water-test". A test was not stored as a current reading.`,
  )
  const id = readId(input, path, ctx)
  const tankId = readNullableText(input, 'tankId', path, ctx)
  const testedAt = readInstantField(input, 'testedAt', path, ctx)
  const temperatureC = readMeasure(input, 'temperatureC', path, ctx)
  const ph = readMeasure(input, 'ph', path, ctx, { min: 0, max: 14 })
  const ammoniaMgL = readMeasure(input, 'ammoniaMgL', path, ctx, { min: 0 })
  const nitriteMgL = readMeasure(input, 'nitriteMgL', path, ctx, { min: 0 })
  const nitrateMgL = readMeasure(input, 'nitrateMgL', path, ctx, { min: 0 })
  const gh = readMeasure(input, 'gh', path, ctx, { min: 0 })
  const kh = readMeasure(input, 'kh', path, ctx, { min: 0 })
  const salinityPpt = readMeasure(input, 'salinityPpt', path, ctx, { min: 0 })
  const notes = readNullableText(input, 'notes', path, ctx)
  const times = stamp(input, path, ctx)
  if (
    !recordKind.ok ||
    !id.ok ||
    !tankId.ok ||
    !testedAt.ok ||
    !temperatureC.ok ||
    !ph.ok ||
    !ammoniaMgL.ok ||
    !nitriteMgL.ok ||
    !nitrateMgL.ok ||
    !gh.ok ||
    !kh.ok ||
    !salinityPpt.ok ||
    !notes.ok ||
    !times.createdAt.ok ||
    !times.updatedAt.ok
  ) {
    return null
  }
  return {
    recordKind: 'water-test',
    id: id.value,
    tankId: tankId.value,
    testedAt: testedAt.value,
    temperatureC: temperatureC.value,
    ph: ph.value,
    ammoniaMgL: ammoniaMgL.value,
    nitriteMgL: nitriteMgL.value,
    nitrateMgL: nitrateMgL.value,
    gh: gh.value,
    kh: kh.value,
    salinityPpt: salinityPpt.value,
    notes: notes.value,
    createdAt: times.createdAt.value,
    updatedAt: times.updatedAt.value,
  }
}

export function readCareLog(input: unknown, path: string, ctx: ReadContext): CareLog | null {
  if (!isRecord(input)) {
    ctx.errors.push(`${path} must be an object.`)
    return null
  }
  noteUnknown(input, CARE_FIELDS, path, ctx)
  const recordKind = readRequiredChoice(
    input,
    'recordKind',
    path,
    ctx,
    ['care-log'] as const,
    `${path}.recordKind must be "care-log".`,
  )
  const origin = readRequiredChoice(
    input,
    'origin',
    path,
    ctx,
    ['observation'] as const,
    `${path}.origin must be "observation". Reference guidance belongs in the species library, not in a care log.`,
  )
  const id = readId(input, path, ctx)
  const tankId = readNullableText(input, 'tankId', path, ctx)
  const livestockId = readNullableText(input, 'livestockId', path, ctx)
  const occurredAt = readInstantField(input, 'occurredAt', path, ctx)
  const kind = readNullableChoice<CareKind>(
    input,
    'kind',
    path,
    ctx,
    CARE_KINDS,
    () => {
      ctx.absentCareKind += 1
    },
    `${path}.kind must be a known care kind or null.`,
  )
  const notes = readNullableText(input, 'notes', path, ctx)
  const times = stamp(input, path, ctx)
  if (
    !recordKind.ok ||
    !origin.ok ||
    !id.ok ||
    !tankId.ok ||
    !livestockId.ok ||
    !occurredAt.ok ||
    !kind.ok ||
    !notes.ok ||
    !times.createdAt.ok ||
    !times.updatedAt.ok
  ) {
    return null
  }
  return {
    recordKind: 'care-log',
    origin: 'observation',
    id: id.value,
    tankId: tankId.value,
    livestockId: livestockId.value,
    occurredAt: occurredAt.value,
    kind: kind.value,
    notes: notes.value,
    createdAt: times.createdAt.value,
    updatedAt: times.updatedAt.value,
  }
}

export function readSpecies(input: unknown, path: string, ctx: ReadContext): Species | null {
  if (!isRecord(input)) {
    ctx.errors.push(`${path} must be an object.`)
    return null
  }
  noteUnknown(input, SPECIES_FIELDS, path, ctx)
  const recordKind = readRequiredChoice(
    input,
    'recordKind',
    path,
    ctx,
    ['species'] as const,
    `${path}.recordKind must be "species".`,
  )
  const id = readId(input, path, ctx)
  const commonName = readRequiredText(input, 'commonName', path, ctx)
  const scientificName = readNullableText(input, 'scientificName', path, ctx)
  const guidance = readGuidance(input.guidance, `${path}.guidance`, ctx)
  const temperatureMinC = readMeasure(input, 'temperatureMinC', path, ctx)
  const temperatureMaxC = readMeasure(input, 'temperatureMaxC', path, ctx)
  const times = stamp(input, path, ctx)
  if (
    !recordKind.ok ||
    !id.ok ||
    !commonName.ok ||
    !scientificName.ok ||
    !guidance.ok ||
    !temperatureMinC.ok ||
    !temperatureMaxC.ok ||
    !times.createdAt.ok ||
    !times.updatedAt.ok
  ) {
    return null
  }
  return {
    recordKind: 'species',
    id: id.value,
    commonName: commonName.value,
    scientificName: scientificName.value,
    guidance: guidance.value,
    temperatureMinC: temperatureMinC.value,
    temperatureMaxC: temperatureMaxC.value,
    createdAt: times.createdAt.value,
    updatedAt: times.updatedAt.value,
  }
}

function readGuidance(input: unknown, path: string, ctx: ReadContext): Read<{ origin: 'reference'; text: string | null }> {
  if (!isRecord(input)) {
    ctx.errors.push(`${path} must be reference material, marked with origin "reference".`)
    return { ok: false }
  }
  noteUnknown(input, ['origin', 'text'], path, ctx)
  if (input.origin !== 'reference') {
    ctx.errors.push(`${path}.origin must be "reference" so library text is not treated as an observation.`)
    return { ok: false }
  }
  const text = readNullableText(input, 'text', path, ctx)
  if (!text.ok) return { ok: false }
  return { ok: true, value: { origin: 'reference', text: text.value } }
}

export function readProposal(input: unknown, path: string, ctx: ReadContext): StockingProposal | null {
  if (!isRecord(input)) {
    ctx.errors.push(`${path} must be an object.`)
    return null
  }
  noteUnknown(input, PROPOSAL_FIELDS, path, ctx)
  const recordKind = readRequiredChoice(
    input,
    'recordKind',
    path,
    ctx,
    ['proposal'] as const,
    `${path}.recordKind must be "proposal". Livestock was not stored as a plan, and a plan was not stored as livestock.`,
  )
  const id = readId(input, path, ctx)
  const title = readRequiredText(input, 'title', path, ctx)
  const speciesId = readNullableText(input, 'speciesId', path, ctx)
  const speciesName = readNullableText(input, 'speciesName', path, ctx)
  const tankId = readNullableText(input, 'tankId', path, ctx)
  const proposedCount = readWholeCount(input, 'proposedCount', path, ctx)
  const status = readNullableChoice<ProposalStatus>(
    input,
    'status',
    path,
    ctx,
    PROPOSAL_STATUSES,
    () => {
      ctx.absentProposalStatus += 1
    },
    `${path}.status must be "idea", "planned", "declined", or null. It was not assumed to be an idea.`,
  )
  const notes = readNullableText(input, 'notes', path, ctx)
  const times = stamp(input, path, ctx)
  if (
    !recordKind.ok ||
    !id.ok ||
    !title.ok ||
    !speciesId.ok ||
    !speciesName.ok ||
    !tankId.ok ||
    !proposedCount.ok ||
    !status.ok ||
    !notes.ok ||
    !times.createdAt.ok ||
    !times.updatedAt.ok
  ) {
    return null
  }
  return {
    recordKind: 'proposal',
    id: id.value,
    title: title.value,
    speciesId: speciesId.value,
    speciesName: speciesName.value,
    tankId: tankId.value,
    proposedCount: proposedCount.value,
    status: status.value,
    notes: notes.value,
    createdAt: times.createdAt.value,
    updatedAt: times.updatedAt.value,
  }
}

export function readBackupPhoto(input: unknown, path: string, ctx: ReadContext): PhotoBackup | null {
  if (!isRecord(input)) {
    ctx.errors.push(`${path} must be an object.`)
    return null
  }
  noteUnknown(input, PHOTO_FIELDS, path, ctx)
  const recordKind = readRequiredChoice(
    input,
    'recordKind',
    path,
    ctx,
    ['photo'] as const,
    `${path}.recordKind must be "photo".`,
  )
  const id = readId(input, path, ctx)
  const subjectKind = readRequiredChoice<SubjectKind>(
    input,
    'subjectKind',
    path,
    ctx,
    SUBJECT_KINDS,
    `${path}.subjectKind must name the record the photo belongs to.`,
  )
  const subjectId = readRequiredText(input, 'subjectId', path, ctx)
  const mediaType = readRequiredChoice(
    input,
    'mediaType',
    path,
    ctx,
    MEDIA_TYPES,
    `${path}.mediaType must be a JPEG, PNG, WebP, GIF, or AVIF image.`,
  )
  const createdAt = readInstantField(input, 'createdAt', path, ctx)
  const encoded = readRequiredText(input, 'dataBase64', path, ctx)
  if (!recordKind.ok || !id.ok || !subjectKind.ok || !subjectId.ok || !mediaType.ok || !createdAt.ok || !encoded.ok) {
    return null
  }
  try {
    const bytes = base64ToBytes(encoded.value)
    if (bytes.length === 0) {
      ctx.errors.push(`${path} has no image data.`)
      return null
    }
  } catch {
    ctx.errors.push(`${path}.dataBase64 is not valid base64. The photo was not replaced with an empty image.`)
    return null
  }
  return {
    recordKind: 'photo',
    id: id.value,
    subjectKind: subjectKind.value,
    subjectId: subjectId.value,
    mediaType: mediaType.value,
    createdAt: createdAt.value,
    dataBase64: encoded.value.replace(/\s/g, ''),
  }
}

export function readStoredPhoto(input: unknown, path: string, ctx: ReadContext): StoredPhoto | null {
  if (!isRecord(input)) {
    ctx.errors.push(`${path} must be an object.`)
    return null
  }
  noteUnknown(input, STORED_PHOTO_FIELDS, path, ctx)
  const recordKind = readRequiredChoice(
    input,
    'recordKind',
    path,
    ctx,
    ['photo'] as const,
    `${path}.recordKind must be "photo".`,
  )
  const id = readId(input, path, ctx)
  const subjectKind = readRequiredChoice<SubjectKind>(
    input,
    'subjectKind',
    path,
    ctx,
    SUBJECT_KINDS,
    `${path}.subjectKind must name the record the photo belongs to.`,
  )
  const subjectId = readRequiredText(input, 'subjectId', path, ctx)
  const mediaType = readRequiredChoice(
    input,
    'mediaType',
    path,
    ctx,
    MEDIA_TYPES,
    `${path}.mediaType must be a JPEG, PNG, WebP, GIF, or AVIF image.`,
  )
  const createdAt = readInstantField(input, 'createdAt', path, ctx)
  const blob = input.blob
  if (!(blob instanceof Blob) || blob.size === 0) {
    ctx.errors.push(`${path} has no stored image data.`)
    return null
  }
  if (!recordKind.ok || !id.ok || !subjectKind.ok || !subjectId.ok || !mediaType.ok || !createdAt.ok) return null
  return {
    recordKind: 'photo',
    id: id.value,
    subjectKind: subjectKind.value,
    subjectId: subjectId.value,
    mediaType: mediaType.value,
    createdAt: createdAt.value,
    blob,
  }
}

function readList<T>(
  rows: unknown[],
  key: string,
  ctx: ReadContext,
  read: (input: unknown, path: string, ctx: ReadContext) => T | null,
): T[] {
  const values: T[] = []
  rows.forEach((row, index) => {
    const before = ctx.errors.length
    const value = read(row, `collections.${key}[${index}]`, ctx)
    if (value && ctx.errors.length === before) values.push(value)
  })
  return values
}

function requireArray(source: Record<string, unknown>, key: string, ctx: ReadContext): unknown[] | null {
  if (!Object.prototype.hasOwnProperty.call(source, key)) {
    ctx.errors.push(
      `The backup has no "${key}" collection. A missing collection is not treated as empty, so nothing was restored.`,
    )
    return null
  }
  const value = source[key]
  if (!Array.isArray(value)) {
    ctx.errors.push(`collections.${key} must be an array.`)
    return null
  }
  return value
}

function uniqueIds(ids: string[], label: string, ctx: ReadContext) {
  const seen = new Set<string>()
  for (const id of ids) {
    if (seen.has(id)) ctx.errors.push(`More than one ${label} record uses the id "${id}".`)
    seen.add(id)
  }
}

function summarize(ctx: ReadContext, extra: string[]): string[] {
  const warnings = [...extra]
  if (ctx.absentMeasurements === 1) {
    warnings.push('1 measurement was missing and left unknown. It was not stored as zero.')
  } else if (ctx.absentMeasurements > 1) {
    warnings.push(
      `${ctx.absentMeasurements} measurements were missing and left unknown. They were not stored as zero.`,
    )
  }
  if (ctx.absentLivestockStatus === 1) {
    warnings.push('Status was missing on 1 livestock entry and left unknown. It is not marked present.')
  } else if (ctx.absentLivestockStatus > 1) {
    warnings.push(
      `Status was missing on ${ctx.absentLivestockStatus} livestock entries and left unknown. They are not marked present.`,
    )
  }
  if (ctx.absentWaterType > 0) {
    warnings.push(
      ctx.absentWaterType === 1
        ? 'Water type was missing on 1 tank and left unknown.'
        : `Water type was missing on ${ctx.absentWaterType} tanks and left unknown.`,
    )
  }
  if (ctx.absentProposalStatus > 0) {
    warnings.push(
      ctx.absentProposalStatus === 1
        ? 'Status was missing on 1 proposal and left unknown. It is not marked as an idea.'
        : `Status was missing on ${ctx.absentProposalStatus} proposals and left unknown. They are not marked as ideas.`,
    )
  }
  if (ctx.absentCareKind > 0) {
    warnings.push(
      ctx.absentCareKind === 1
        ? 'Kind was missing on 1 care log and left unknown.'
        : `Kind was missing on ${ctx.absentCareKind} care logs and left unknown.`,
    )
  }
  if (ctx.unknownFields.length > 0) {
    const shown = ctx.unknownFields.slice(0, 8)
    const extraCount = ctx.unknownFields.length - shown.length
    warnings.push(
      `Unknown fields are not kept: ${shown.join(', ')}${extraCount > 0 ? `, and ${extraCount} more` : ''}.`,
    )
  }
  return warnings
}

export function parseBackup(input: unknown): ParseResult {
  const ctx = createReadContext()
  if (!isRecord(input)) {
    return { ok: false, errors: ['The backup must be a JSON object. Nothing was changed.'], warnings: [] }
  }
  if (input.format !== 'tankkeeper-backup') {
    return {
      ok: false,
      errors: ['This file is not a Tankkeeper backup. Nothing was changed.'],
      warnings: [],
    }
  }
  noteUnknown(
    input,
    ['format', 'formatVersion', 'schemaVersion', 'app', 'appVersion', 'exportedAt', 'preferences', 'collections'],
    'backup',
    ctx,
  )
  if (!Object.prototype.hasOwnProperty.call(input, 'formatVersion')) {
    ctx.errors.push(
      `formatVersion is missing. This Tankkeeper reads version ${BACKUP_FORMAT_VERSION}. Nothing was restored.`,
    )
  } else if (input.formatVersion !== BACKUP_FORMAT_VERSION) {
    ctx.errors.push(
      `This backup uses format version ${String(input.formatVersion)}, and this Tankkeeper reads version ${BACKUP_FORMAT_VERSION}. Nothing was restored.`,
    )
  }
  if (!Object.prototype.hasOwnProperty.call(input, 'schemaVersion')) {
    ctx.errors.push(
      `schemaVersion is missing. This app stores schema version ${SCHEMA_VERSION} and did not guess how to convert the file.`,
    )
  } else if (input.schemaVersion !== SCHEMA_VERSION) {
    ctx.errors.push(
      `This backup was written for schema version ${String(input.schemaVersion)}. This app stores schema version ${SCHEMA_VERSION} and did not guess how to convert it.`,
    )
  }
  if (input.app !== 'tankkeeper') ctx.errors.push('The app field must be "tankkeeper". Nothing was restored.')
  if (typeof input.appVersion !== 'string' || input.appVersion.trim() === '') {
    ctx.errors.push('appVersion must say which Tankkeeper version wrote the file.')
  }
  const exported = typeof input.exportedAt === 'string' ? parseInstant(input.exportedAt) : null
  if (!exported) {
    ctx.errors.push('exportedAt must be a UTC timestamp with a timezone.')
  }
  const preferences = readPreferences(input.preferences, 'preferences', ctx)
  let tanks: Tank[] = []
  let livestock: Livestock[] = []
  let waterTests: WaterTest[] = []
  let careLogs: CareLog[] = []
  let species: Species[] = []
  let proposals: StockingProposal[] = []
  let photos: PhotoBackup[] = []
  if (!isRecord(input.collections)) {
    ctx.errors.push('collections must be an object. Missing records were not treated as empty.')
  } else {
    noteUnknown(
      input.collections,
      COLLECTION_FIELDS.map((field) => field.key),
      'collections',
      ctx,
    )
    for (const key of Object.keys(input.collections)) {
      if (!COLLECTION_FIELDS.some((field) => field.key === key)) {
        ctx.errors.push(
          `The backup contains a collection this version does not understand (${key}). Nothing was restored.`,
        )
      }
    }
    const tankRows = requireArray(input.collections, 'tanks', ctx)
    const livestockRows = requireArray(input.collections, 'livestock', ctx)
    const testRows = requireArray(input.collections, 'waterTests', ctx)
    const careRows = requireArray(input.collections, 'careLogs', ctx)
    const speciesRows = requireArray(input.collections, 'species', ctx)
    const proposalRows = requireArray(input.collections, 'proposals', ctx)
    const photoRows = requireArray(input.collections, 'photos', ctx)
    if (tankRows) tanks = readList(tankRows, 'tanks', ctx, readTank)
    if (livestockRows) livestock = readList(livestockRows, 'livestock', ctx, readLivestock)
    if (testRows) waterTests = readList(testRows, 'waterTests', ctx, readWaterTest)
    if (careRows) careLogs = readList(careRows, 'careLogs', ctx, readCareLog)
    if (speciesRows) species = readList(speciesRows, 'species', ctx, readSpecies)
    if (proposalRows) proposals = readList(proposalRows, 'proposals', ctx, readProposal)
    if (photoRows) photos = readList(photoRows, 'photos', ctx, readBackupPhoto)
  }
  uniqueIds(tanks.map((item) => item.id), 'tank', ctx)
  uniqueIds(livestock.map((item) => item.id), 'livestock', ctx)
  uniqueIds(waterTests.map((item) => item.id), 'water test', ctx)
  uniqueIds(careLogs.map((item) => item.id), 'care log', ctx)
  uniqueIds(species.map((item) => item.id), 'species', ctx)
  uniqueIds(proposals.map((item) => item.id), 'proposal', ctx)
  uniqueIds(photos.map((item) => item.id), 'photo', ctx)

  const dangling: string[] = []
  if (ctx.errors.length === 0) {
    const tankIds = new Set(tanks.map((item) => item.id))
    const speciesIds = new Set(species.map((item) => item.id))
    const livestockIds = new Set(livestock.map((item) => item.id))
    const testIds = new Set(waterTests.map((item) => item.id))
    const careIds = new Set(careLogs.map((item) => item.id))
    const proposalIds = new Set(proposals.map((item) => item.id))
    const missingTank = (id: string | null) => id !== null && !tankIds.has(id)
    const missingSpecies = (id: string | null) => id !== null && !speciesIds.has(id)
    const livestockTanks = livestock.filter((item) => missingTank(item.tankId)).length
    const livestockSpecies = livestock.filter((item) => missingSpecies(item.speciesId)).length
    const testTanks = waterTests.filter((item) => missingTank(item.tankId)).length
    const careTanks = careLogs.filter((item) => missingTank(item.tankId)).length
    const careAnimals = careLogs.filter((item) => item.livestockId !== null && !livestockIds.has(item.livestockId)).length
    const proposalTanks = proposals.filter((item) => missingTank(item.tankId)).length
    const proposalSpecies = proposals.filter((item) => missingSpecies(item.speciesId)).length
    if (livestockTanks) dangling.push(`${livestockTanks} livestock entry links were kept even though the tank id is not in the file.`)
    if (livestockSpecies) dangling.push(`${livestockSpecies} livestock entry links were kept even though the species id is not in the file.`)
    if (testTanks) dangling.push(`${testTanks} water-test links were kept even though the tank id is not in the file.`)
    if (careTanks) dangling.push(`${careTanks} care-log tank links were kept even though the tank id is not in the file.`)
    if (careAnimals) dangling.push(`${careAnimals} care-log livestock links were kept even though that animal is not in the file.`)
    if (proposalTanks) dangling.push(`${proposalTanks} proposal tank links were kept even though the tank id is not in the file.`)
    if (proposalSpecies) dangling.push(`${proposalSpecies} proposal species links were kept even though the species id is not in the file.`)
    for (const entry of species) {
      if (
        entry.temperatureMinC !== null &&
        entry.temperatureMaxC !== null &&
        entry.temperatureMinC > entry.temperatureMaxC
      ) {
        dangling.push(
          `Species "${entry.commonName}" has a minimum temperature above its maximum. Both values were kept as recorded.`,
        )
      }
    }
    let photoBytes = 0
    for (const photo of photos) photoBytes += Math.floor((photo.dataBase64.length * 3) / 4)
    if (photoBytes > 20_000_000) {
      dangling.push('The photos in this file are large. This browser may run out of space while restoring.')
    }
    const photoLinks = photos.filter((photo) => {
      if (photo.subjectKind === 'tank') return !tankIds.has(photo.subjectId)
      if (photo.subjectKind === 'livestock') return !livestockIds.has(photo.subjectId)
      if (photo.subjectKind === 'water-test') return !testIds.has(photo.subjectId)
      if (photo.subjectKind === 'care-log') return !careIds.has(photo.subjectId)
      if (photo.subjectKind === 'species') return !speciesIds.has(photo.subjectId)
      return !proposalIds.has(photo.subjectId)
    }).length
    if (photoLinks) dangling.push(`${photoLinks} photos point at a record that is not in the file. The photos were kept.`)
  }

  const warnings = summarize(ctx, dangling)
  if (ctx.errors.length > 0 || !preferences || !exported || typeof input.appVersion !== 'string') {
    return { ok: false, errors: ctx.errors, warnings }
  }
  return {
    ok: true,
    warnings,
    backup: {
      format: 'tankkeeper-backup',
      formatVersion: 1,
      schemaVersion: 1,
      app: 'tankkeeper',
      appVersion: input.appVersion.trim(),
      exportedAt: exported,
      preferences,
      collections: { tanks, livestock, waterTests, careLogs, species, proposals, photos },
    },
  }
}

export function photosFromBackup(photos: PhotoBackup[]): StoredPhoto[] {
  return photos.map((photo) => ({
    recordKind: 'photo',
    id: photo.id,
    subjectKind: photo.subjectKind,
    subjectId: photo.subjectId,
    mediaType: photo.mediaType,
    createdAt: photo.createdAt,
    blob: base64ToBlob(photo.dataBase64, photo.mediaType),
  }))
}

export async function createBackup(
  snapshot: AquariumSnapshot,
  exportedAt = new Date().toISOString(),
): Promise<TankkeeperBackup> {
  if (!snapshot.preferencesReadable || snapshot.issues.length > 0) {
    throw new StorageError(
      'failed',
      'Export is blocked because a stored record could not be read. No file was created.',
    )
  }
  const photos = await Promise.all(
    snapshot.photos.map(async (photo) => ({
      recordKind: 'photo' as const,
      id: photo.id,
      subjectKind: photo.subjectKind,
      subjectId: photo.subjectId,
      mediaType: photo.mediaType,
      createdAt: photo.createdAt,
      dataBase64: await blobToBase64(photo.blob),
    })),
  )
  return {
    format: 'tankkeeper-backup',
    formatVersion: 1,
    schemaVersion: 1,
    app: 'tankkeeper',
    appVersion: APP_VERSION,
    exportedAt,
    preferences: { ...snapshot.preferences },
    collections: {
      tanks: snapshot.tanks.map((item) => ({ ...item })),
      livestock: snapshot.livestock.map((item) => ({ ...item })),
      waterTests: snapshot.waterTests.map((item) => ({ ...item })),
      careLogs: snapshot.careLogs.map((item) => ({ ...item })),
      species: snapshot.species.map((item) => ({ ...item, guidance: { ...item.guidance } })),
      proposals: snapshot.proposals.map((item) => ({ ...item })),
      photos,
    },
  }
}

export function buildImportPreview(current: AquariumSnapshot | null, result: ParseResult): ImportPreview {
  const warnings = [...result.warnings]
  if (!current) {
    warnings.unshift(
      'Records already stored on this device could not be read, so this preview cannot say what a restore would remove.',
    )
  } else if (current.issues.length > 0 || !current.preferencesReadable) {
    warnings.unshift(
      'Some records already stored on this device could not be read. Counts below include only readable records. A restore replaces the whole database, including anything this page could not show.',
    )
  }
  if (result.ok) {
    warnings.push('Restore replaces the records on this device. It does not merge them with the file.')
    if (current) {
      for (const field of COLLECTION_FIELDS) {
        const onDevice = current[field.key].length
        const incoming = result.backup.collections[field.key].length
        if (onDevice > 0 && incoming === 0) {
          warnings.push(
            `The file has no ${field.label.toLowerCase()}. Restore would remove the ${onDevice} currently stored.`,
          )
        }
      }
    }
  }
  let timezoneChange: string | null = null
  if (result.ok && current?.preferencesReadable && current.preferences.timeZone !== result.backup.preferences.timeZone) {
    timezoneChange = `Display timezone would change from ${current.preferences.timeZone} to ${result.backup.preferences.timeZone}.`
  }
  return {
    ok: result.ok,
    errors: result.ok ? [] : result.errors,
    warnings,
    exportedAt: result.ok ? result.backup.exportedAt : null,
    formatVersion: result.ok ? result.backup.formatVersion : null,
    timezoneChange,
    counts: COLLECTION_FIELDS.map((field) => ({
      key: field.key,
      label: field.label,
      current: current ? current[field.key].length : null,
      incoming: result.ok ? result.backup.collections[field.key].length : null,
    })),
  }
}
