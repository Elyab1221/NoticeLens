import type { Notice } from './types'

// Some IndexedDB implementations in temporary browser sessions accept binary
// buffers but reject File and Blob values. Keep this representation local.
type FileBytes = {
  name: string
  type: string
  lastModified: number
  contents: ArrayBuffer
}
export type StoredNotice = Omit<Notice, 'original'> & { original?: File | FileBytes }

export function restoreNotice(row: StoredNotice): Notice {
  const { original, ...fields } = row
  if (!original || !('contents' in original)) return { ...fields, original }
  const { contents, name, type, lastModified } = original
  return { ...fields, original: new File([contents], name, { type, lastModified }) }
}

function fileStorageFailure(error: unknown) {
  const issue = error as { name?: string; message?: string } | null
  return (
    issue?.name === 'DataCloneError' ||
    (issue?.name === 'UnknownError' && /\b(?:File|Blob)\b/i.test(issue.message || ''))
  )
}

let useBuffers = false

// Read bytes outside the transaction. Each attempt must run the complete
// transaction, including ownership, revision and pending-sync checks.
export async function storeOriginal(
  file: StoredNotice['original'],
  commit: (original: StoredNotice['original']) => Promise<void>,
) {
  if (!file || 'contents' in file) return commit(file)
  if (!useBuffers) {
    try {
      await commit(file)
      return
    } catch (error) {
      if (!fileStorageFailure(error)) throw error
    }
  }
  const { name, type, lastModified } = file
  const contents = await file.arrayBuffer()
  await commit({ name, type, lastModified, contents })
  useBuffers = true
}
