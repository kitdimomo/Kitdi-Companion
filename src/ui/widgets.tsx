import { useEffect, useState, type ReactNode } from 'react'
import type { AquariumSnapshot } from '../domain/types.ts'
import { useDatabase } from './useDatabase.ts'

export function Page({ title, lede, children }: { title: string; lede?: string; children: ReactNode }) {
  return (
    <section className="page">
      <header className="page-head">
        <h1>{title}</h1>
        {lede ? <p className="lede">{lede}</p> : null}
      </header>
      {children}
    </section>
  )
}

export function Facts({ rows }: { rows: Array<{ label: string; value: string }> }) {
  return (
    <dl className="facts">
      {rows.map((row) => (
        <div className="fact" key={row.label}>
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function StoredImage({ blob, alt }: { blob: Blob; alt: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    const reader = new FileReader()
    reader.onload = () => {
      if (live && typeof reader.result === 'string') setUrl(reader.result)
    }
    reader.readAsDataURL(blob)
    return () => {
      live = false
    }
  }, [blob])
  if (!url) return null
  return <img className="photo" src={url} alt={alt} />
}

export function RecordPage({
  title,
  lede,
  children,
}: {
  title: string
  lede: string
  children: (snapshot: AquariumSnapshot) => ReactNode
}) {
  const { state } = useDatabase()
  return (
    <Page title={title} lede={lede}>
      {state.status === 'loading' ? <p className="empty">Opening the aquarium database…</p> : null}
      {state.status === 'failed' ? (
        <p className="empty">This page has no counts to show because the database could not be read.</p>
      ) : null}
      {state.status === 'ready' ? children(state.snapshot) : null}
    </Page>
  )
}
