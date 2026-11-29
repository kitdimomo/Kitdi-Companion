import type { AquariumSnapshot, Livestock, StoredPhoto, WaterTest } from './types.ts'

export const LATEST_TEST_LABEL = 'Latest recorded test'
export const LIVE_READING_NOTE =
  'This is the newest test stored for this tank. It is not a live reading.'
export const OBSERVATION_LABEL = 'Our observation'
export const REFERENCE_LABEL = 'Reference guidance'
export const PROPOSAL_LABEL = 'Proposal, not livestock'

export interface CountSummary {
  kind: 'none' | 'complete' | 'incomplete'
  entries: number
  total: number | null
  unknownEntries: number
}

export function livestockGroups(livestock: Livestock[]) {
  return {
    present: livestock.filter((animal) => animal.status === 'present'),
    removed: livestock.filter((animal) => animal.status === 'removed'),
    unknownStatus: livestock.filter((animal) => animal.status === null),
  }
}

export function countPresentAnimals(present: Livestock[]): CountSummary {
  if (present.length === 0) {
    return { kind: 'none', entries: 0, total: null, unknownEntries: 0 }
  }
  let total = 0
  let unknownEntries = 0
  for (const animal of present) {
    if (animal.count === null) unknownEntries += 1
    else total += animal.count
  }
  if (unknownEntries > 0) {
    return { kind: 'incomplete', entries: present.length, total: null, unknownEntries }
  }
  return { kind: 'complete', entries: present.length, total, unknownEntries: 0 }
}

export function presentAnimalSentence(summary: CountSummary): string {
  if (summary.kind === 'none') return 'No animals are recorded as still in a tank.'
  if (summary.kind === 'incomplete') {
    const entry = summary.entries === 1 ? 'entry is' : 'entries are'
    const unknown = summary.unknownEntries === 1 ? '1 of them has no count' : `${summary.unknownEntries} of them have no count`
    return `${summary.entries} ${entry} recorded as still in a tank. ${unknown}, so no total is shown.`
  }
  const entry = summary.entries === 1 ? 'entry is' : 'entries are'
  const animals = summary.total === 1 ? 'animal' : 'animals'
  return `${summary.entries} ${entry} recorded as still in a tank, totaling ${summary.total} ${animals}.`
}

export function tankSentence(count: number): string {
  if (count === 0) return 'No tanks are stored in this browser.'
  if (count === 1) return '1 tank is stored in this browser.'
  return `${count} tanks are stored in this browser.`
}

export function removedSentence(count: number): string {
  if (count === 0) return 'No livestock entries are filed as no longer kept.'
  if (count === 1) {
    return '1 livestock entry is filed as no longer kept. It is history, not current stock.'
  }
  return `${count} livestock entries are filed as no longer kept. They are history, not current stock.`
}

export function unknownStatusSentence(count: number): string {
  if (count === 0) return 'No livestock entries are missing a status.'
  if (count === 1) {
    return '1 livestock entry has no status. It is not counted as present, and it is not filed as removed.'
  }
  return `${count} livestock entries have no status. They are not counted as present, and they are not filed as removed.`
}

export function proposalSentence(count: number): string {
  if (count === 0) return 'No stocking proposals are stored.'
  if (count === 1) return '1 stocking proposal is stored. It is not livestock.'
  return `${count} stocking proposals are stored. They are not livestock.`
}

export function testSentence(count: number): string {
  if (count === 0) return 'No water tests are recorded.'
  if (count === 1) return '1 water test is recorded. It stays a measurement from that time.'
  return `${count} water tests are recorded. Each stays a measurement from its own time.`
}

export function careSentence(count: number): string {
  if (count === 0) return 'No care observations are recorded.'
  if (count === 1) return '1 care observation is recorded. Library guidance is kept separately.'
  return `${count} care observations are recorded. Library guidance is kept separately.`
}

export function speciesSentence(count: number): string {
  if (count === 0) return 'No species reference entries are stored.'
  if (count === 1) {
    return '1 species reference entry is stored. Its guidance is not an observation from this aquarium.'
  }
  return `${count} species reference entries are stored. Their guidance is not an observation from this aquarium.`
}

export function photoSentence(count: number): string {
  if (count === 0) return 'No photos are stored.'
  if (count === 1) return '1 photo is stored in this browser.'
  return `${count} photos are stored in this browser.`
}

export function snapshotIsEmpty(snapshot: AquariumSnapshot): boolean {
  return (
    snapshot.tanks.length === 0 &&
    snapshot.livestock.length === 0 &&
    snapshot.waterTests.length === 0 &&
    snapshot.careLogs.length === 0 &&
    snapshot.species.length === 0 &&
    snapshot.proposals.length === 0 &&
    snapshot.photos.length === 0
  )
}

export function latestRecordedTest(tests: WaterTest[], tankId: string): WaterTest | null {
  let latest: WaterTest | null = null
  let latestTime = Number.NEGATIVE_INFINITY
  for (const test of tests) {
    if (test.tankId !== tankId) continue
    const time = new Date(test.testedAt).getTime()
    if (!latest || time > latestTime || (time === latestTime && test.id > latest.id)) {
      latest = test
      latestTime = time
    }
  }
  return latest
}

export function byInstantDesc<T>(items: T[], time: (item: T) => string): T[] {
  return [...items].sort((a, b) => new Date(time(b)).getTime() - new Date(time(a)).getTime())
}

export function byLabel<T>(items: T[], label: (item: T) => string, id: (item: T) => string): T[] {
  return [...items].sort(
    (a, b) => label(a).localeCompare(label(b), 'en') || id(a).localeCompare(id(b)),
  )
}

export function orphanPhotos(snapshot: AquariumSnapshot): StoredPhoto[] {
  return snapshot.photos.filter((photo) => !subjectExists(snapshot, photo))
}

function subjectExists(snapshot: AquariumSnapshot, photo: StoredPhoto): boolean {
  if (photo.subjectKind === 'tank') return snapshot.tanks.some((item) => item.id === photo.subjectId)
  if (photo.subjectKind === 'livestock') {
    return snapshot.livestock.some((item) => item.id === photo.subjectId)
  }
  if (photo.subjectKind === 'water-test') {
    return snapshot.waterTests.some((item) => item.id === photo.subjectId)
  }
  if (photo.subjectKind === 'care-log') {
    return snapshot.careLogs.some((item) => item.id === photo.subjectId)
  }
  if (photo.subjectKind === 'species') {
    return snapshot.species.some((item) => item.id === photo.subjectId)
  }
  return snapshot.proposals.some((item) => item.id === photo.subjectId)
}
