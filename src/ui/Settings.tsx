import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { DEFAULT_TIME_ZONE, backupFilename, formatTimestamp, timeZoneOptions } from '../domain/time.ts'
import { buildImportPreview, parseBackup, type ImportPreview } from '../storage/backup.ts'
import { toStorageError } from '../storage/errors.ts'
import { APP_VERSION, DATABASE_NAME, SCHEMA_VERSION } from '../storage/schema.ts'
import { RESTORE_ACKNOWLEDGEMENT } from '../storage/store.ts'
import { Facts, Page } from './widgets.tsx'
import { useDatabase } from './useDatabase.ts'

type ImportUi =
  | { step: 'idle' }
  | { step: 'reading' }
  | { step: 'preview'; fileName: string; raw: unknown; preview: ImportPreview }
  | { step: 'restoring'; fileName: string; raw: unknown; preview: ImportPreview }
  | { step: 'restored'; message: string }
  | { step: 'error'; message: string }

export function SettingsPage() {
  const { state, replaceSnapshot } = useDatabase()
  const snapshot = state.status === 'ready' ? state.snapshot : null
  const savedZone = snapshot?.preferencesReadable ? snapshot.preferences.timeZone : null
  const token = savedZone ?? 'unread'
  const [draft, setDraft] = useState<{ value: string; token: string } | null>(null)
  const selectedZone = draft && draft.token === token ? draft.value : (savedZone ?? DEFAULT_TIME_ZONE)
  const [zoneMessage, setZoneMessage] = useState<{ kind: 'saving' | 'saved' | 'error'; text: string } | null>(
    null,
  )
  const [importState, setImportState] = useState<ImportUi>({ step: 'idle' })
  const [confirmed, setConfirmed] = useState(false)
  const [fileKey, setFileKey] = useState(0)
  const [exportMessage, setExportMessage] = useState<{ kind: 'preparing' | 'ready' | 'error'; text: string } | null>(
    null,
  )
  const [download, setDownload] = useState<{ url: string; name: string } | null>(null)
  const downloadRef = useRef<string | null>(null)

  useEffect(() => {
    return () => {
      if (downloadRef.current) URL.revokeObjectURL(downloadRef.current)
    }
  }, [])

  const zones = timeZoneOptions(selectedZone)
  const canSaveZone = state.status === 'ready' && selectedZone !== savedZone && zoneMessage?.kind !== 'saving'

  async function saveZone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (state.status !== 'ready' || !canSaveZone) return
    setZoneMessage({ kind: 'saving', text: 'Saving the timezone…' })
    try {
      const next = await state.store.saveTimeZone(selectedZone)
      replaceSnapshot(next)
      setDraft(null)
      setZoneMessage({
        kind: 'saved',
        text: `Timezone saved on this device. Times will show in ${next.preferences.timeZone}.`,
      })
    } catch (error) {
      setZoneMessage({ kind: 'error', text: toStorageError(error).message })
    }
  }

  function clearDownload() {
    if (downloadRef.current) URL.revokeObjectURL(downloadRef.current)
    downloadRef.current = null
    setDownload(null)
  }

  async function prepareExport() {
    if (state.status !== 'ready') return
    clearDownload()
    setExportMessage({ kind: 'preparing', text: 'Reading records from this browser…' })
    try {
      const backup = await state.store.exportBackup()
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const name = backupFilename(backup.exportedAt, state.snapshot.preferences.timeZone)
      downloadRef.current = url
      setDownload({ url, name })
      setExportMessage({
        kind: 'ready',
        text: 'The backup is ready. It was read from this browser and has not been uploaded.',
      })
    } catch (error) {
      clearDownload()
      setExportMessage({ kind: 'error', text: toStorageError(error).message })
    }
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null
    setConfirmed(false)
    if (!file) {
      setImportState({ step: 'idle' })
      return
    }
    setImportState({ step: 'reading' })
    let text: string
    try {
      text = await file.text()
    } catch {
      setImportState({ step: 'error', message: 'The file could not be read. Nothing was changed.' })
      return
    }
    let raw: unknown
    try {
      raw = JSON.parse(text) as unknown
    } catch {
      setImportState({ step: 'error', message: 'This file is not valid JSON. Nothing was changed.' })
      return
    }
    const preview = buildImportPreview(snapshot, parseBackup(raw))
    setImportState({ step: 'preview', fileName: file.name, raw, preview })
  }

  async function restore() {
    if (state.status !== 'ready') return
    if (importState.step !== 'preview' || !importState.preview.ok || !confirmed) return
    const { raw, fileName, preview } = importState
    setImportState({ step: 'restoring', fileName, raw, preview })
    try {
      const next = await state.store.restoreBackup(raw, RESTORE_ACKNOWLEDGEMENT)
      replaceSnapshot(next)
      setConfirmed(false)
      setFileKey((value) => value + 1)
      setImportState({
        step: 'restored',
        message: `The records in this browser were replaced with the backup. Tanks stored now: ${next.tanks.length}. Livestock entries stored now: ${next.livestock.length}.`,
      })
    } catch (error) {
      const storageError = toStorageError(error)
      setImportState({ step: 'error', message: storageError.message })
      if (storageError.persisted) {
        try {
          replaceSnapshot(await state.store.load())
        } catch {
          // The message already says the write happened but the read-back failed.
        }
      }
    }
  }

  const importStatus = importStatusText(importState)
  const blockingExport = snapshot !== null && (snapshot.issues.length > 0 || !snapshot.preferencesReadable)

  return (
    <Page
      title="Settings"
      lede="This copy of Tankkeeper keeps its records on this device."
    >
      <section className="card prose">
        <h2>Where records live</h2>
        <p>
          Tankkeeper stores this aquarium in IndexedDB in this browser, on this device. Refreshing the
          page or restarting the browser does not clear it. It is not uploaded, and it does not
          automatically sync to your phone, another computer, or a different browser. A backup file is
          how you move or keep a copy.
        </p>
        <p>Clearing this site’s data in the browser removes the aquarium.</p>
        {state.status === 'ready' ? (
          <Facts
            rows={[
              { label: 'Database', value: DATABASE_NAME },
              { label: 'Schema', value: String(SCHEMA_VERSION) },
              { label: 'App', value: APP_VERSION },
              { label: 'Place', value: 'This browser’s IndexedDB' },
            ]}
          />
        ) : null}
        {state.status === 'loading' ? <p>Opening the aquarium database…</p> : null}
      </section>

      {state.status === 'ready' ? (
        <section className="card">
          <h2>Measurements</h2>
          {snapshot?.preferencesReadable ? (
            <>
              <p className="prose">
                Volume is stored in litres, length in centimetres, and temperature in Celsius. This
                version does not convert other units.
              </p>
              <Facts
                rows={[
                  { label: 'Volume', value: 'Litres (L)' },
                  { label: 'Length', value: 'Centimetres (cm)' },
                  { label: 'Temperature', value: 'Celsius (°C)' },
                ]}
              />
            </>
          ) : (
            <p>
              Saved units could not be read. This version uses litres, centimetres, and Celsius, and it
              has not written over the stored settings.
            </p>
          )}
        </section>
      ) : null}

      {state.status === 'ready' ? (
        <section className="card">
          <h2>Display timezone</h2>
          <p className="prose">
            Timestamps are stored in UTC and shown in this timezone. The default is {DEFAULT_TIME_ZONE}.
          </p>
          <form onSubmit={(event) => void saveZone(event)}>
            <label className="field" htmlFor="timezone">
              Display timezone
            </label>
            <select
              id="timezone"
              value={selectedZone}
              onChange={(event) => {
                setDraft({ value: event.target.value, token })
                setZoneMessage(null)
              }}
            >
              {zones.map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </select>
            <p className="note">
              {savedZone
                ? `Saved timezone: ${savedZone}.`
                : 'Saved timezone: could not be read. The list is only a display choice until you save.'}
            </p>
            <div className="actions">
              <button type="submit" disabled={!canSaveZone}>
                Save timezone
              </button>
            </div>
            {zoneMessage ? (
              <p role="status" className={zoneMessage.kind === 'error' ? 'error-text' : zoneMessage.kind === 'saved' ? 'saved-text' : 'note'}>
                {zoneMessage.text}
              </p>
            ) : null}
          </form>
        </section>
      ) : null}

      {state.status === 'ready' ? (
        <section className="card">
          <h2>Backup export</h2>
          <p className="prose">
            Export writes a versioned JSON file from the records in this browser. It does not upload
            them.
          </p>
          {blockingExport ? (
            <p>Export is unavailable until every stored record can be read. Nothing will be downloaded.</p>
          ) : (
            <div className="actions">
              <button type="button" onClick={() => void prepareExport()} disabled={exportMessage?.kind === 'preparing'}>
                Prepare backup
              </button>
              {download && exportMessage?.kind === 'ready' ? (
                <a className="button" href={download.url} download={download.name}>
                  Save {download.name}
                </a>
              ) : null}
            </div>
          )}
          {exportMessage ? (
            <p role="status" className={exportMessage.kind === 'error' ? 'error-text' : exportMessage.kind === 'ready' ? 'saved-text' : 'note'}>
              {exportMessage.text}
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="card">
        <h2>Backup import</h2>
        <p className="prose">
          Import reads a Tankkeeper backup, checks it, and shows a preview. Records stay as they are
          until you confirm a restore. Restore replaces what is stored here. It does not merge, and it
          never runs just because a file was chosen.
        </p>
        {state.status !== 'ready' ? (
          <p>A file can still be checked. Restore stays unavailable until the database can be opened.</p>
        ) : null}
        <label className="file-field" htmlFor="backup-file">
          Backup file
          <input
            key={fileKey}
            id="backup-file"
            type="file"
            accept="application/json,.json"
            onChange={(event) => void onFile(event)}
            disabled={importState.step === 'restoring'}
          />
        </label>
        {importStatus ? (
          <p
            role={importState.step === 'error' ? 'alert' : 'status'}
            className={
              importState.step === 'error' || (importState.step === 'preview' && !importState.preview.ok)
                ? 'error-text'
                : importState.step === 'restored'
                  ? 'saved-text'
                  : 'note'
            }
          >
            {importStatus}
          </p>
        ) : null}
        {importState.step === 'preview' || importState.step === 'restoring' ? (
          <Preview
            fileName={importState.fileName}
            preview={importState.preview}
            timeZone={snapshot?.preferences.timeZone ?? DEFAULT_TIME_ZONE}
          />
        ) : null}
        {state.status === 'ready' && importState.step === 'preview' && importState.preview.ok ? (
          <div className="restore">
            <p id="restore-help">
              Restore replaces tanks, livestock, water tests, care logs, species, proposals, photos, and
              saved settings on this device. It does not merge with what is already here.
            </p>
            <label className="confirm" htmlFor="confirm-restore">
              <input
                id="confirm-restore"
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
              />
              <span>I want to replace the records stored in this browser with this file.</span>
            </label>
            <div className="actions">
              <button type="button" disabled={!confirmed} aria-describedby="restore-help" onClick={() => void restore()}>
                Replace records on this device
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </Page>
  )
}

function importStatusText(state: ImportUi): string | null {
  if (state.step === 'reading') return 'Reading the file…'
  if (state.step === 'preview' && state.preview.ok) {
    return 'Preview ready. Records stay as they are until you confirm.'
  }
  if (state.step === 'preview' && !state.preview.ok) {
    return 'This file cannot be restored. Nothing was changed.'
  }
  if (state.step === 'restoring') return 'Replacing records…'
  if (state.step === 'restored') return state.message
  if (state.step === 'error') return state.message
  return null
}

function Preview({
  fileName,
  preview,
  timeZone,
}: {
  fileName: string
  preview: ImportPreview
  timeZone: string
}) {
  return (
    <div className="stack">
      <h3>Preview of {fileName}</h3>
      <Facts
        rows={[
          { label: 'Format', value: preview.formatVersion === null ? 'Not available' : String(preview.formatVersion) },
          {
            label: 'Exported',
            value: preview.exportedAt ? `${formatTimestamp(preview.exportedAt, timeZone)} (${timeZone})` : 'Not available',
          },
        ]}
      />
      {preview.timezoneChange ? <p>{preview.timezoneChange}</p> : null}
      <div className="table-wrap">
        <table>
          <caption>Records in the file and on this device</caption>
          <thead>
            <tr>
              <th scope="col">Records</th>
              <th scope="col">On this device</th>
              <th scope="col">In the file</th>
            </tr>
          </thead>
          <tbody>
            {preview.counts.map((row) => (
              <tr key={row.key}>
                <th scope="row">{row.label}</th>
                <td>{row.current === null ? 'Could not be read' : String(row.current)}</td>
                <td>{row.incoming === null ? 'Not available' : String(row.incoming)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {preview.errors.length > 0 ? (
        <>
          <h3>Problems</h3>
          <ul className="issues">
            {preview.errors.slice(0, 20).map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
          {preview.errors.length > 20 ? <p>{preview.errors.length - 20} more problems were found.</p> : null}
        </>
      ) : null}
      {preview.warnings.length > 0 ? (
        <>
          <h3>{preview.ok ? 'Before you restore' : 'Notes'}</h3>
          <ul className="issues">
            {preview.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  )
}
