import { describe, expect, it } from 'vitest'
import { describeDomException } from './errors.ts'

describe('storage failures', () => {
  it('describes quota and blocked database errors without claiming a save', () => {
    expect(describeDomException(new DOMException('full', 'QuotaExceededError')).message).toMatch(/Nothing new was saved/)
    expect(describeDomException(new DOMException('no', 'SecurityError')).code).toBe('unavailable')
    expect(describeDomException(new DOMException('stop', 'AbortError')).persisted).toBe(false)
  })
})
