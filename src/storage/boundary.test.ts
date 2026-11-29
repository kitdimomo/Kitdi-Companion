import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

function files(dir: string): string[] {
  const found: string[] = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) found.push(...files(path))
    else if ((name.endsWith('.ts') || name.endsWith('.tsx')) && !name.endsWith('.test.ts')) found.push(path)
  }
  return found
}

describe('storage boundary', () => {
  it('mentions the IndexedDB API only inside the database adapter', () => {
    const root = join(process.cwd(), 'src')
    const allowed = join(root, 'storage', 'indexeddb.ts')
    for (const file of files(root)) {
      if (file === allowed) continue
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/indexedDB/)
    }
  })
})
