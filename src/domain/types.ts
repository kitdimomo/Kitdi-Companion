export const WATER_TYPES = ['fresh', 'salt', 'brackish'] as const
export type WaterType = (typeof WATER_TYPES)[number]

export const LIVESTOCK_STATUSES = ['present', 'removed'] as const
export type LivestockStatus = (typeof LIVESTOCK_STATUSES)[number]

export const CARE_KINDS = [
  'water-change',
  'feeding',
  'maintenance',
  'observation',
  'dosing',
  'other',
] as const
export type CareKind = (typeof CARE_KINDS)[number]

export const PROPOSAL_STATUSES = ['idea', 'planned', 'declined'] as const
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number]

export const SUBJECT_KINDS = [
  'tank',
  'livestock',
  'water-test',
  'care-log',
  'species',
  'proposal',
] as const
export type SubjectKind = (typeof SUBJECT_KINDS)[number]

export interface Preferences {
  recordKind: 'preferences'
  id: 'preferences'
  volumeUnit: 'L'
  lengthUnit: 'cm'
  temperatureUnit: 'C'
  timeZone: string
  updatedAt: string
}

export interface Tank {
  recordKind: 'tank'
  id: string
  name: string
  volumeLitres: number | null
  lengthCm: number | null
  widthCm: number | null
  heightCm: number | null
  waterType: WaterType | null
  startedOn: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface Livestock {
  recordKind: 'livestock'
  id: string
  name: string
  speciesId: string | null
  speciesName: string | null
  tankId: string | null
  count: number | null
  status: LivestockStatus | null
  acquiredOn: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface WaterTest {
  recordKind: 'water-test'
  id: string
  tankId: string | null
  testedAt: string
  temperatureC: number | null
  ph: number | null
  ammoniaMgL: number | null
  nitriteMgL: number | null
  nitrateMgL: number | null
  gh: number | null
  kh: number | null
  salinityPpt: number | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface CareLog {
  recordKind: 'care-log'
  origin: 'observation'
  id: string
  tankId: string | null
  livestockId: string | null
  occurredAt: string
  kind: CareKind | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface SpeciesGuidance {
  origin: 'reference'
  text: string | null
}

export interface Species {
  recordKind: 'species'
  id: string
  commonName: string
  scientificName: string | null
  guidance: SpeciesGuidance
  temperatureMinC: number | null
  temperatureMaxC: number | null
  createdAt: string
  updatedAt: string
}

export interface StockingProposal {
  recordKind: 'proposal'
  id: string
  title: string
  speciesId: string | null
  speciesName: string | null
  tankId: string | null
  proposedCount: number | null
  status: ProposalStatus | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface StoredPhoto {
  recordKind: 'photo'
  id: string
  subjectKind: SubjectKind
  subjectId: string
  mediaType: string
  createdAt: string
  blob: Blob
}

export interface PhotoBackup {
  recordKind: 'photo'
  id: string
  subjectKind: SubjectKind
  subjectId: string
  mediaType: string
  createdAt: string
  dataBase64: string
}

export interface AquariumSnapshot {
  schemaVersion: number
  preferences: Preferences
  preferencesReadable: boolean
  tanks: Tank[]
  livestock: Livestock[]
  waterTests: WaterTest[]
  careLogs: CareLog[]
  species: Species[]
  proposals: StockingProposal[]
  photos: StoredPhoto[]
  issues: string[]
}
