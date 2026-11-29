import { describe, expect, it } from 'vitest'
import { ROUTES, matchRoute } from './routes.ts'

describe('routes', () => {
  it('covers the eight sections', () => {
    expect(ROUTES.map((route) => route.label)).toEqual([
      'Overview',
      'Tanks',
      'Livestock',
      'Water Tests',
      'Care',
      'Species Library',
      'Planner',
      'Settings',
    ])
    expect(matchRoute('/tanks/')).toBe('tanks')
    expect(matchRoute('/missing')).toBe('not-found')
  })
})
