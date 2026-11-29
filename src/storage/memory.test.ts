import { describe, expect, it } from 'vitest'
import type { StoredPhoto } from '../domain/types.ts'
import { base64ToBytes } from './codec.ts'
import { parseBackup } from './backup.ts'
import { createMemoryStore } from './memory.ts'
import { RESTORE_ACKNOWLEDGEMENT } from './store.ts'

describe('photo backup', () => {
  it('round-trips image bytes without inventing a photo', async () => {
    const bytes = Uint8Array.from([137, 80, 78, 71, 1, 2, 3, 4])
    const copy = new ArrayBuffer(bytes.byteLength)
    new Uint8Array(copy).set(bytes)
    const photo: StoredPhoto = {
      recordKind: 'photo',
      id: 'photo-1',
      subjectKind: 'tank',
      subjectId: 'missing-tank',
      mediaType: 'image/png',
      createdAt: '2024-06-15T12:00:00.000Z',
      blob: new Blob([copy], { type: 'image/png' }),
    }
    const backup = await createMemoryStore({ photos: [photo] }).exportBackup()
    const parsed = parseBackup(backup)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(Array.from(base64ToBytes(parsed.backup.collections.photos[0]?.dataBase64 ?? ''))).toEqual([
      137, 80, 78, 71, 1, 2, 3, 4,
    ])
    expect(parsed.warnings.join(' ')).toMatch(/photos point/)
    const restored = await createMemoryStore().restoreBackup(backup, RESTORE_ACKNOWLEDGEMENT)
    const restoredBytes = new Uint8Array(await restored.photos[0]!.blob.arrayBuffer())
    expect(Array.from(restoredBytes)).toEqual([137, 80, 78, 71, 1, 2, 3, 4])
  })
})
