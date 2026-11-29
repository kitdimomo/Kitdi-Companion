export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    const end = Math.min(index + chunk, bytes.length)
    let piece = ''
    for (let cursor = index; cursor < end; cursor += 1) {
      const byte = bytes[cursor]
      if (byte === undefined) continue
      piece += String.fromCharCode(byte)
    }
    binary += piece
  }
  return btoa(binary)
}

export function base64ToBytes(value: string): Uint8Array {
  const normalized = value.replace(/\s/g, '')
  if (normalized === '' || normalized.length % 4 === 1 || !/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) {
    throw new Error('Invalid base64')
  }
  let binary: string
  try {
    binary = atob(normalized)
  } catch {
    throw new Error('Invalid base64')
  }
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

export function base64ToBlob(dataBase64: string, mediaType: string): Blob {
  const bytes = base64ToBytes(dataBase64)
  const copy = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(copy).set(bytes)
  return new Blob([copy], { type: mediaType })
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  return bytesToBase64(bytes)
}
