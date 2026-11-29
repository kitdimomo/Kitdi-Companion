import {
  careKindLabel,
  formatCount,
  proposalStatusLabel,
  temperatureRange,
  waterRows,
} from '../domain/display.ts'
import {
  OBSERVATION_LABEL,
  PROPOSAL_LABEL,
  REFERENCE_LABEL,
  livestockGroups,
} from '../domain/present.ts'
import { formatTimestamp } from '../domain/time.ts'
import type { AquariumSnapshot, StoredPhoto } from '../domain/types.ts'
import {
  animalFacts,
  linkedAnimal,
  linkedTank,
  orderedCare,
  orderedLivestock,
  orderedProposals,
  orderedSpecies,
  orderedTanks,
  orderedTests,
  photosFor,
  proposalSpecies,
  tankFacts,
} from './record-text.ts'
import { Facts, RecordPage, StoredImage } from './widgets.tsx'

export function TanksPage() {
  return (
    <RecordPage title="Tanks" lede="Tanks kept in this browser.">
      {(snapshot) =>
        snapshot.tanks.length === 0 ? (
          <p className="empty">{readableEmpty(snapshot.issues, 'No tanks are stored in this browser.')}</p>
        ) : (
          <div className="stack">
            {orderedTanks(snapshot).map((tank) => (
              <article className="card" key={tank.id}>
                <h2>{tank.name}</h2>
                <Facts rows={tankFacts(tank, snapshot)} />
                {tank.notes ? <p>{tank.notes}</p> : null}
                <PhotoRow
                  photos={photosFor(snapshot, 'tank', tank.id)}
                  name={tank.name}
                  timeZone={snapshot.preferences.timeZone}
                />
              </article>
            ))}
          </div>
        )
      }
    </RecordPage>
  )
}

export function LivestockPage() {
  return (
    <RecordPage
      title="Livestock"
      lede="Animals actually recorded in your tanks. Proposals stay in the Planner and are not listed here."
    >
      {(snapshot) => {
        if (snapshot.livestock.length === 0) {
          return (
            <p className="empty">
              {readableEmpty(
                snapshot.issues,
                'No livestock are stored in this browser. Proposed stocking is listed in the Planner, and it is not added here.',
              )}
            </p>
          )
        }
        const groups = livestockGroups(snapshot.livestock)
        const sections = [
          ['Still in a tank', orderedLivestock(groups.present)],
          ['Status not recorded', orderedLivestock(groups.unknownStatus)],
          ['No longer kept', orderedLivestock(groups.removed)],
        ] as const
        return (
          <div className="stack">
            {sections
              .filter(([, animals]) => animals.length > 0)
              .map(([title, animals]) => (
                <AnimalGroup key={title} title={title} animals={animals} snapshot={snapshot} />
              ))}
          </div>
        )
      }}
    </RecordPage>
  )
}

function AnimalGroup({
  title,
  animals,
  snapshot,
}: {
  title: string
  animals: AquariumSnapshot['livestock']
  snapshot: AquariumSnapshot
}) {
  return (
    <section className="stack">
      <h2>{title}</h2>
      {animals.map((animal) => (
        <article className="card" key={animal.id}>
          <h3>{animal.name}</h3>
          <Facts rows={animalFacts(animal, snapshot)} />
          {animal.notes ? <p>{animal.notes}</p> : null}
          <PhotoRow
            photos={photosFor(snapshot, 'livestock', animal.id)}
            name={animal.name}
            timeZone={snapshot.preferences.timeZone}
          />
        </article>
      ))}
    </section>
  )
}

export function WaterTestsPage() {
  return (
    <RecordPage
      title="Water Tests"
      lede="Past measurements. A test stays a record of that moment, and it is not treated as the water right now."
    >
      {(snapshot) =>
        snapshot.waterTests.length === 0 ? (
          <p className="empty">{readableEmpty(snapshot.issues, 'No water tests are recorded.')}</p>
        ) : (
          <div className="stack">
            {orderedTests(snapshot).map((test) => (
              <article className="card" key={test.id}>
                <p className="kicker">Recorded test</p>
                <h2>{linkedTank(snapshot, test.tankId)}</h2>
                <p>{formatTimestamp(test.testedAt, snapshot.preferences.timeZone)}</p>
                <Facts rows={waterRows(test)} />
                {test.notes ? <p>{test.notes}</p> : null}
                <PhotoRow
                  photos={photosFor(snapshot, 'water-test', test.id)}
                  name={`the test on ${formatTimestamp(test.testedAt, snapshot.preferences.timeZone)}`}
                  timeZone={snapshot.preferences.timeZone}
                />
              </article>
            ))}
          </div>
        )
      }
    </RecordPage>
  )
}

export function CarePage() {
  return (
    <RecordPage
      title="Care"
      lede="Actions and observations recorded for this aquarium. Species library guidance is not mixed into this list."
    >
      {(snapshot) =>
        snapshot.careLogs.length === 0 ? (
          <p className="empty">
            {readableEmpty(
              snapshot.issues,
              'No care observations are recorded. Reference guidance lives in the Species Library and is not shown here.',
            )}
          </p>
        ) : (
          <div className="stack">
            {orderedCare(snapshot).map((log) => (
              <article className="card observation" key={log.id}>
                <p className="kicker">{OBSERVATION_LABEL}</p>
                <h2>{careKindLabel(log.kind)}</h2>
                <Facts
                  rows={[
                    { label: 'When', value: formatTimestamp(log.occurredAt, snapshot.preferences.timeZone) },
                    { label: 'Tank', value: linkedTank(snapshot, log.tankId) },
                    { label: 'Animal', value: linkedAnimal(snapshot, log.livestockId) },
                  ]}
                />
                {log.notes ? <p>{log.notes}</p> : null}
                <PhotoRow
                  photos={photosFor(snapshot, 'care-log', log.id)}
                  name="this care log"
                  timeZone={snapshot.preferences.timeZone}
                />
              </article>
            ))}
          </div>
        )
      }
    </RecordPage>
  )
}

export function SpeciesPage() {
  return (
    <RecordPage
      title="Species Library"
      lede="Reference material. Guidance on this page is not an observation from your water."
    >
      {(snapshot) =>
        snapshot.species.length === 0 ? (
          <p className="empty">{readableEmpty(snapshot.issues, 'No species reference entries are stored.')}</p>
        ) : (
          <div className="stack">
            {orderedSpecies(snapshot).map((entry) => (
              <article className="card" key={entry.id}>
                <h2>{entry.commonName}</h2>
                <Facts
                  rows={[
                    { label: 'Scientific name', value: entry.scientificName ?? 'Not recorded' },
                    { label: 'Temperature', value: temperatureRange(entry) },
                  ]}
                />
                <div className="reference">
                  <p className="kicker">{REFERENCE_LABEL}</p>
                  <p>{entry.guidance.text ?? 'No guidance recorded.'}</p>
                </div>
                <PhotoRow
                  photos={photosFor(snapshot, 'species', entry.id)}
                  name={entry.commonName}
                  timeZone={snapshot.preferences.timeZone}
                />
              </article>
            ))}
          </div>
        )
      }
    </RecordPage>
  )
}

export function PlannerPage() {
  return (
    <RecordPage title="Planner" lede="Stocking you are considering. Nothing on this page is livestock.">
      {(snapshot) =>
        snapshot.proposals.length === 0 ? (
          <p className="empty">
            {readableEmpty(
              snapshot.issues,
              'No stocking proposals are stored. A proposal is not an animal in a tank.',
            )}
          </p>
        ) : (
          <div className="stack">
            {orderedProposals(snapshot).map((proposal) => (
              <article className="card proposal" key={proposal.id}>
                <p className="kicker">{PROPOSAL_LABEL}</p>
                <h2>{proposal.title}</h2>
                <Facts
                  rows={[
                    { label: 'Species', value: proposalSpecies(proposal, snapshot.species) },
                    { label: 'Tank', value: linkedTank(snapshot, proposal.tankId) },
                    { label: 'Proposed count', value: formatCount(proposal.proposedCount) },
                    { label: 'Status', value: proposalStatusLabel(proposal.status) },
                  ]}
                />
                {proposal.notes ? <p>{proposal.notes}</p> : null}
                <PhotoRow
                  photos={photosFor(snapshot, 'proposal', proposal.id)}
                  name={proposal.title}
                  timeZone={snapshot.preferences.timeZone}
                />
              </article>
            ))}
          </div>
        )
      }
    </RecordPage>
  )
}

function readableEmpty(issues: string[], clear: string): string {
  if (issues.length === 0) return clear
  return 'Nothing readable is shown in this section. Anything that failed to load is named above and was not replaced with a blank record.'
}

function PhotoRow({ photos, name, timeZone }: { photos: StoredPhoto[]; name: string; timeZone: string }) {
  if (photos.length === 0) return null
  return (
    <div className="photo-row">
      {photos.map((photo) => (
        <figure key={photo.id}>
          <StoredImage blob={photo.blob} alt={`Photo stored with ${name}`} />
          <figcaption>Stored photo, {formatTimestamp(photo.createdAt, timeZone)}</figcaption>
        </figure>
      ))}
    </div>
  )
}
