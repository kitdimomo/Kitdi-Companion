import {
  dimensionSummary,
  formatCount,
  formatMeasure,
  livestockStatusLabel,
  NOT_RECORDED,
  waterTypeLabel,
} from '../domain/display.ts'
import { byInstantDesc, byLabel } from '../domain/present.ts'
import { formatCalendarDate } from '../domain/time.ts'
import type { AquariumSnapshot, Livestock, Species, StockingProposal, Tank, WaterTest, CareLog } from '../domain/types.ts'

export function tankFacts(tank: Tank, snapshot: AquariumSnapshot) {
  return [
    { label: 'Volume', value: formatMeasure(tank.volumeLitres, snapshot.preferences.volumeUnit) },
    { label: 'Dimensions', value: dimensionSummary(tank) },
    { label: 'Water', value: waterTypeLabel(tank.waterType) },
    { label: 'Started', value: formatCalendarDate(tank.startedOn) },
  ]
}

export function animalFacts(animal: Livestock, snapshot: AquariumSnapshot) {
  return [
    { label: 'Species', value: speciesText(animal, snapshot.species) },
    { label: 'Tank', value: linkedTank(snapshot, animal.tankId) },
    { label: 'Count', value: formatCount(animal.count) },
    { label: 'Status', value: livestockStatusLabel(animal.status) },
    { label: 'Acquired', value: formatCalendarDate(animal.acquiredOn) },
  ]
}

export function linkedTank(snapshot: AquariumSnapshot, id: string | null): string {
  if (id === null) return NOT_RECORDED
  const tank = snapshot.tanks.find((item) => item.id === id)
  return tank ? tank.name : 'No tank with this id is stored'
}

export function linkedAnimal(snapshot: AquariumSnapshot, id: string | null): string {
  if (id === null) return NOT_RECORDED
  const animal = snapshot.livestock.find((item) => item.id === id)
  return animal ? animal.name : 'No livestock entry with this id is stored'
}

function speciesText(animal: Livestock, species: Species[]): string {
  if (animal.speciesId !== null) {
    const entry = species.find((item) => item.id === animal.speciesId)
    if (entry) return entry.commonName
  }
  if (animal.speciesName !== null) return animal.speciesName
  if (animal.speciesId !== null) return 'Linked species is not in the library'
  return NOT_RECORDED
}

export function proposalSpecies(proposal: StockingProposal, species: Species[]): string {
  if (proposal.speciesId !== null) {
    const entry = species.find((item) => item.id === proposal.speciesId)
    if (entry) return entry.commonName
  }
  if (proposal.speciesName !== null) return proposal.speciesName
  if (proposal.speciesId !== null) return 'Linked species is not in the library'
  return NOT_RECORDED
}

export function orderedTanks(snapshot: AquariumSnapshot): Tank[] {
  return byLabel(snapshot.tanks, (tank) => tank.name, (tank) => tank.id)
}

export function orderedLivestock(animals: Livestock[]): Livestock[] {
  return byLabel(animals, (animal) => animal.name, (animal) => animal.id)
}

export function orderedTests(snapshot: AquariumSnapshot): WaterTest[] {
  return byInstantDesc(snapshot.waterTests, (test) => test.testedAt)
}

export function orderedCare(snapshot: AquariumSnapshot): CareLog[] {
  return byInstantDesc(snapshot.careLogs, (log) => log.occurredAt)
}

export function orderedSpecies(snapshot: AquariumSnapshot): Species[] {
  return byLabel(snapshot.species, (entry) => entry.commonName, (entry) => entry.id)
}

export function orderedProposals(snapshot: AquariumSnapshot): StockingProposal[] {
  return byLabel(snapshot.proposals, (proposal) => proposal.title, (proposal) => proposal.id)
}

export function photosFor(snapshot: AquariumSnapshot, kind: AquariumSnapshot['photos'][number]['subjectKind'], id: string) {
  return snapshot.photos.filter((photo) => photo.subjectKind === kind && photo.subjectId === id)
}
