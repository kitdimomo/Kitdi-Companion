import { useCallback, useEffect, useState } from 'react'
import { matchRoute } from '../routes.ts'

export function useRoute() {
  const [pathname, setPathname] = useState(() => window.location.pathname)

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const go = useCallback((href: string) => {
    const next = new URL(href, window.location.origin)
    if (next.pathname === window.location.pathname) return
    window.history.pushState(null, '', next.pathname)
    setPathname(next.pathname)
  }, [])

  return { id: matchRoute(pathname), pathname, go }
}
