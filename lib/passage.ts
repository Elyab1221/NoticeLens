import type { Fact, PageData } from './types'
import { marker } from './layout'

export const compact = (s: string) => s.replace(/\s+/g, ' ').trim()
type TextIndex = { source: string; normalized: string; offsets: Uint32Array }
const indices = new WeakMap<PageData, TextIndex>()

// Match against collapsed whitespace, but keep indices in the original page.
// A WeakMap keeps this derived index out of IndexedDB and cloud records.
function indexFor(page: PageData) {
  const cached = indices.get(page)
  const source = page.text
  if (cached?.source === source) return cached
  const normalized = source.replace(/\s+/g, ' ')
  const offsets = new Uint32Array(normalized.length + 1)
  let i = 0
  for (let pos = 0; pos < source.length; pos++) {
    offsets[i++] = pos
    if (/\s/.test(source[pos])) while (pos + 1 < source.length && /\s/.test(source[pos + 1])) pos++
  }
  offsets[i] = source.length
  const index = { source, normalized, offsets }
  indices.set(page, index)
  return index
}

export function locate(page: PageData | undefined, quote: string) {
  const needle = compact(quote)
  if (!page || needle.length < 3) return
  const { normalized, offsets } = indexFor(page)
  const i = normalized.indexOf(needle)
  if (i < 0) return
  const start = offsets[i]
  const end = offsets[i + needle.length]
  return { start, end }
}

// A list marker or a final full stop can be outside a shorter verbatim
// quotation. Compare the covered characters, never a bag of keywords.
export function passageId(f: Fact, pages: PageData[]) {
  const page = pages[f.page - 1]
  const span = locate(page, f.quote)
  if (!span) return JSON.stringify([f.page, 'missing', compact(f.quote)])
  const quote = page.text.slice(span.start, span.end)
  const prefix = quote.match(marker)?.[0].length || 0
  const start = span.start + prefix + (quote.slice(prefix).match(/^\s+/)?.[0].length || 0)
  const end = span.end - (quote.match(/[.።]\s*$/)?.[0].length || 0)
  return [f.page, start, end].join(':')
}

export function sourcePosition(f: Fact, pages: PageData[]) {
  const page = pages[f.page - 1]
  const span = locate(page, f.quote)
  if (!span) return
  const positions = page.positions
  const first = positions?.findLastIndex(([index]) => index <= span.start) ?? -1
  const last = positions?.findLastIndex(([index]) => index < span.end) ?? -1
  return {
    page: f.page,
    ...span,
    original: page.text.slice(span.start, span.end),
    lines: first >= 0 ? positions?.slice(first, last + 1) : undefined,
  }
}

export function findingId(f: Fact, pages: PageData[]) {
  const value = compact(f.value)
  // A single sentence can specify several different dates or criteria.
  return JSON.stringify([passageId(f, pages), f.kind, value === compact(f.quote) ? '' : value])
}
