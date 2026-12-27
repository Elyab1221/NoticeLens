// Only bytes identify an upload. Names, metadata and OCR can all differ.
const digests = new WeakMap<File, Promise<string>>()
export function fingerprint(file: File) {
  const previous = digests.get(file)
  if (previous) return previous
  const pending = file.arrayBuffer().then(async (buffer) => {
    const hash = await crypto.subtle.digest('SHA-256', buffer)
    return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')
  })
  digests.set(file, pending)
  void pending.catch(() => digests.delete(file))
  return pending
}

export class DuplicateNotice extends Error {
  constructor(public readonly existing: string) {
    super('duplicate')
  }
}
