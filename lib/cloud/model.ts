import { z } from 'zod'
import { SourceList } from '../research'
import { stages, type Stage } from '../opportunity'
import type { Notice } from '../types'

const label = z.string().max(512)
const language = z.enum(['en', 'am'])
const recordId = z.string().regex(/^[a-zA-Z0-9_-]{16,80}$/)
const page = z.number().int().min(1).max(20)
const moment = z.number().int().nonnegative().max(8640000000000000)
const itemId = z.string().max(120100)
const fact = z
  .object({
    kind: z.enum([
      'date',
      'institution',
      'restriction',
      'eligibility',
      'requirement',
      'document',
      'instruction',
      'term',
      'unclear',
      'purpose',
      'audience',
    ]),
    quote: z.string().min(1).max(120000),
    value: z.string().max(120000),
    page,
    note: z.string().max(1600).optional(),
    iso: z.iso.date().optional(),
    optional: z.boolean().optional(),
    uncertain: z.boolean().optional(),
  })
  .strict()
const plan = z
  .object({
    stage: z.enum(stages).optional(),
    responses: z
      .array(z.object({ key: z.string().max(245000), value: z.string().max(48) }).strict())
      .max(800)
      .optional(),
    personal: z
      .array(
        z
          .object({
            id: label.regex(/^personal-[\d-]+$/),
            title: z.string().trim().min(1).max(140),
            description: z.string().max(500).optional(),
            due: z.union([z.literal(''), z.iso.date()]).optional(),
          })
          .strict(),
      )
      .max(100)
      .optional(),
    notes: z
      .array(z.object({ id: itemId, text: z.string().max(1500) }).strict())
      .max(500)
      .optional(),
  })
  .strict()
const content = z
  .object({
    id: recordId,
    title: label,
    category: label,
    sourceKind: z.literal('text').optional(),
    created: moment,
    updated: moment.optional(),
    language,
    pages: z
      .array(
        z
          .object({
            text: z.string().max(120000),
            ocr: z.boolean(),
            heading: label.optional(),
            confidence: z.number().min(0).max(100).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(20),
    facts: z.array(fact).max(300),
    checked: z.array(itemId).max(500),
    summary: z.string().max(2400).optional(),
    explanation: z.string().max(4000).optional(),
    translations: z
      .array(
        z
          .object({
            by: z.literal('student').optional(),
            original: z.string().max(120000),
            translated: z.string().max(260000),
            target: language,
            page: page.optional(),
          })
          .strict(),
      )
      .max(100),
    provider: label.optional(),
    warnings: z.array(label).max(100).optional(),
    omitted: z.number().int().nonnegative().max(300).optional(),
    opportunity: plan.optional(),
    research: SourceList.optional(),
  })
  .strict()
  .refine(
    (n) =>
      n.pages.reduce((count, p) => count + p.text.length, 0) <= 120000 &&
      n.facts.every((f) => f.page <= n.pages.length) &&
      n.translations.every((x) => !x.page || x.page <= n.pages.length),
  )
export const Preferences = z.object({ name: z.string().max(48), language }).strict()
export type Preferences = z.infer<typeof Preferences>
export const Envelope = z
  .object({
    uid: z.string().min(1).max(128),
    rev: z.number().int().positive().max(2147483647),
    kind: z.enum(['notice', 'preferences', 'removed']),
    body: z.string().max(850000),
    filename: z
      .string()
      .max(255)
      .refine((s) => !s || /^[^/\\]+\.(?:pdf|jpe?g|png)$/i.test(s)),
  })
  .strict()
export type Envelope = z.infer<typeof Envelope>
export type SyncIssue = 'conflict' | 'invalid' | 'size' | 'connection' | 'file' | 'permission'
export type Link = {
  uid: string
  id: string
  title: string
  rev: number
  pending: boolean
  seq: number
  backup: boolean
  deleted?: boolean
  prefs?: Preferences
  issue?: SyncIssue
  conflict?: number
  other?: {
    kind: 'removed' | 'preferences' | 'notice' | 'erased'
    stage?: Stage
    checked?: number
    updated?: number
  }
}
export type Remote = Envelope & { id: string }
export type Data =
  | { kind: 'preferences'; prefs: Preferences }
  | { kind: 'notice'; notice: Notice }
  | { kind: 'removed' }
export class SyncError extends Error {
  constructor(
    public issue: SyncIssue,
    public conflict?: number,
  ) {
    super(issue)
  }
}
export function encode(link: Link, n?: Notice): Envelope {
  const kind = link.deleted ? 'removed' : link.id === 'settings' ? 'preferences' : 'notice'
  let body = ''
  if (kind === 'preferences') body = JSON.stringify(Preferences.parse(link.prefs))
  if (kind === 'notice') {
    if (!n || link.id !== n.id || link.uid !== n.owner) throw new SyncError('invalid')
    // An explicit allowlist prevents device paths, file bytes, credentials and
    // any future unrelated Notice properties from silently entering backups.
    const { owner: _, localVersion: __, original: ___, fingerprint: ____, ...data } = n
    // PDF coordinates are only used with the local viewer.
    const pages = data.pages.map((page) => {
      const copy = { ...page }
      delete copy.positions
      delete copy.rawText
      return copy
    })
    body = JSON.stringify(content.parse({ ...data, pages }))
  }
  if (new TextEncoder().encode(body).byteLength > 850000) throw new SyncError('size')
  return Envelope.parse({
    kind,
    uid: link.uid,
    rev: link.rev + 1,
    body,
    filename: kind === 'notice' && link.backup ? n?.original?.name || '' : '',
  })
}
export function decode(record: Remote, uid: string): Data {
  const { id, ...raw } = record
  const entry = Envelope.parse(raw)
  if (entry.uid !== uid) throw new SyncError('permission')
  if (id === 'settings' && entry.kind === 'preferences' && !entry.filename)
    return { kind: 'preferences', prefs: Preferences.parse(JSON.parse(entry.body)) }
  recordId.parse(id)
  if (entry.kind === 'removed' && !entry.body && !entry.filename) return { kind: 'removed' }
  if (entry.kind !== 'notice') throw new SyncError('invalid')
  const data = content.parse(JSON.parse(entry.body))
  if (data.id !== id) throw new SyncError('invalid')
  return { kind: 'notice', notice: { ...data, owner: uid } }
}
