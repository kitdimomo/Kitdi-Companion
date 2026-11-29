export const ROUTES = [
  { id: 'overview', path: '/', label: 'Overview', title: 'Overview' },
  { id: 'tanks', path: '/tanks', label: 'Tanks', title: 'Tanks' },
  { id: 'livestock', path: '/livestock', label: 'Livestock', title: 'Livestock' },
  { id: 'water-tests', path: '/water-tests', label: 'Water Tests', title: 'Water Tests' },
  { id: 'care', path: '/care', label: 'Care', title: 'Care' },
  { id: 'species', path: '/species', label: 'Species Library', title: 'Species Library' },
  { id: 'planner', path: '/planner', label: 'Planner', title: 'Planner' },
  { id: 'settings', path: '/settings', label: 'Settings', title: 'Settings' },
] as const

export type RouteId = (typeof ROUTES)[number]['id']

export function matchRoute(pathname: string): RouteId | 'not-found' {
  const trimmed = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
  const found = ROUTES.find((route) => route.path === (trimmed || '/'))
  return found ? found.id : 'not-found'
}

export function routeById(id: RouteId): (typeof ROUTES)[number] {
  const found = ROUTES.find((route) => route.id === id)
  if (!found) return ROUTES[0]
  return found
}
