import { useEffect } from 'react'
import { ROUTES, routeById, type RouteId } from '../routes.ts'
import { useDatabase } from './useDatabase.ts'
import { useRoute } from './useRoute.ts'
import { Overview } from './Overview.tsx'
import { CarePage, LivestockPage, PlannerPage, SpeciesPage, TanksPage, WaterTestsPage } from './collections.tsx'
import { SettingsPage } from './Settings.tsx'
import { Page } from './widgets.tsx'

export function Shell() {
  const route = useRoute()
  const { state, retry } = useDatabase()
  const title = route.id === 'not-found' ? 'Not found' : routeById(route.id).title

  useEffect(() => {
    document.title = `${title} · Tankkeeper`
  }, [title])

  useEffect(() => {
    const content = document.getElementById('content')
    content?.focus({ preventScroll: true })
  }, [route.id])

  useEffect(() => {
    const current = document.querySelector<HTMLElement>('.tabbar a[aria-current="page"]')
    const parent = current?.parentElement
    if (!current || !parent) return
    const left = current.offsetLeft - parent.clientWidth / 2 + current.clientWidth / 2
    parent.scrollTo({ left: Math.max(0, left) })
  }, [route.id])

  return (
    <div className="shell">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <aside className="sidebar">
        <p className="brand">Tankkeeper</p>
        <p className="brand-note">Records stay on this device.</p>
        <nav className="side-nav" aria-label="Sections">
          {ROUTES.map((item) => (
            <SectionLink
              key={item.id}
              href={item.path}
              label={item.label}
              current={route.id === item.id}
              onNavigate={route.go}
            />
          ))}
        </nav>
      </aside>
      <div className="main-column">
        <header className="mobile-bar">
          <p className="brand">Tankkeeper</p>
        </header>
        {state.status === 'failed' ? (
          <div className="banner error" role="alert">
            <p>{state.error.message}</p>
            <button type="button" onClick={retry}>
              Try again
            </button>
          </div>
        ) : null}
        {state.status === 'ready' && state.snapshot.issues.length > 0 ? (
          <div className="banner" role="status">
            <p>
              {state.snapshot.issues.length === 1
                ? '1 stored record could not be read. It is hidden, and it was not replaced with a zero.'
                : `${state.snapshot.issues.length} stored records could not be read. They are hidden, and they were not replaced with zeros.`}
            </p>
            <ul className="issues">
              {state.snapshot.issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          </div>
        ) : null}
        <main id="content" tabIndex={-1}>
          <PageContent id={route.id} onNavigate={route.go} />
        </main>
      </div>
      <nav className="tabbar" aria-label="Sections">
        {ROUTES.map((item) => (
          <SectionLink
            key={item.id}
            href={item.path}
            label={item.label}
            current={route.id === item.id}
            onNavigate={route.go}
          />
        ))}
      </nav>
    </div>
  )
}

function PageContent({ id, onNavigate }: { id: RouteId | 'not-found'; onNavigate: (href: string) => void }) {
  if (id === 'overview') return <Overview />
  if (id === 'tanks') return <TanksPage />
  if (id === 'livestock') return <LivestockPage />
  if (id === 'water-tests') return <WaterTestsPage />
  if (id === 'care') return <CarePage />
  if (id === 'species') return <SpeciesPage />
  if (id === 'planner') return <PlannerPage />
  if (id === 'settings') return <SettingsPage />
  return (
    <Page title="This page is not part of Tankkeeper" lede="The aquarium sections are in the navigation.">
      <a
        className="button secondary"
        href="/"
        onClick={(event) => {
          event.preventDefault()
          onNavigate('/')
        }}
      >
        Back to Overview
      </a>
    </Page>
  )
}

function SectionLink({
  href,
  label,
  current,
  onNavigate,
}: {
  href: string
  label: string
  current: boolean
  onNavigate: (href: string) => void
}) {
  return (
    <a
      href={href}
      aria-current={current ? 'page' : undefined}
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        onNavigate(href)
      }}
    >
      {label}
    </a>
  )
}
