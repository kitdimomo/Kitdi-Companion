import { waterRows } from '../domain/display.ts'
import {
  LATEST_TEST_LABEL,
  LIVE_READING_NOTE,
  careSentence,
  countPresentAnimals,
  latestRecordedTest,
  livestockGroups,
  orphanPhotos,
  photoSentence,
  presentAnimalSentence,
  proposalSentence,
  removedSentence,
  snapshotIsEmpty,
  speciesSentence,
  tankSentence,
  testSentence,
  unknownStatusSentence,
} from '../domain/present.ts'
import { formatTimestamp } from '../domain/time.ts'
import type { AquariumSnapshot } from '../domain/types.ts'
import { Facts, RecordPage, StoredImage } from './widgets.tsx'

export function Overview() {
  return (
    <RecordPage
      title="Overview"
      lede="A picture of what is stored on this device. Empty means nothing is recorded yet."
    >
      {(snapshot) => <OverviewBody snapshot={snapshot} />}
    </RecordPage>
  )
}

function OverviewBody({ snapshot }: { snapshot: AquariumSnapshot }) {
  if (snapshotIsEmpty(snapshot)) {
    if (snapshot.issues.length > 0) {
      return (
        <p className="empty">
          Records are stored, but they could not be read. This page is not treating that as an empty
          aquarium.
        </p>
      )
    }
    return (
      <p className="empty">
        Nothing is recorded in this browser yet. Tanks, livestock, water tests, care logs, species
        notes, and stocking proposals will show up here when they are stored. A backup can be
        restored from Settings.
      </p>
    )
  }
  const groups = livestockGroups(snapshot.livestock)
  const orphans = orphanPhotos(snapshot)
  return (
    <div className="stack">
      <section className="card">
        <h2>Stored on this device</h2>
        <p>{tankSentence(snapshot.tanks.length)}</p>
        <p>{presentAnimalSentence(countPresentAnimals(groups.present))}</p>
        <p>{removedSentence(groups.removed.length)}</p>
        <p>{unknownStatusSentence(groups.unknownStatus.length)}</p>
        <p>{proposalSentence(snapshot.proposals.length)}</p>
        <p>{testSentence(snapshot.waterTests.length)}</p>
        <p>{careSentence(snapshot.careLogs.length)}</p>
        <p>{speciesSentence(snapshot.species.length)}</p>
        <p>{photoSentence(snapshot.photos.length)}</p>
        <p className="note">Times shown in {snapshot.preferences.timeZone}.</p>
      </section>
      {snapshot.tanks.map((tank) => {
        const latest = latestRecordedTest(snapshot.waterTests, tank.id)
        return (
          <article className="card" key={tank.id}>
            <h2>{tank.name}</h2>
            <p className="kicker">{LATEST_TEST_LABEL}</p>
            {latest ? (
              <>
                <p>{formatTimestamp(latest.testedAt, snapshot.preferences.timeZone)}</p>
                <Facts rows={waterRows(latest)} />
                <p className="note">{LIVE_READING_NOTE}</p>
              </>
            ) : (
              <p>No water test recorded for this tank.</p>
            )}
          </article>
        )
      })}
      {orphans.length > 0 ? (
        <section className="card">
          <h2>Photos not linked to a stored record</h2>
          <div className="photo-row">
            {orphans.map((photo) => (
              <figure key={photo.id}>
                <StoredImage blob={photo.blob} alt="Stored photo not linked to a current record" />
                <figcaption>
                  Stored photo, {formatTimestamp(photo.createdAt, snapshot.preferences.timeZone)}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}
