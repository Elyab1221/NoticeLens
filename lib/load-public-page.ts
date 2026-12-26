import { compact } from './analysis'
import { readWebpage } from './read-webpage'
import { publicPage, PublicResult } from './public-pages'

// Every excerpt must be a contiguous passage. Keep headings with short status
// values, and keep list items with "you must" or "one of" to preserve conditions.
export function publicPassages(text: string) {
  const lines = text.split('\n').map(compact).filter(Boolean)
  const candidates = new Map<string, number>()
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i]
    if (/^(?:latest from |related news|other funding available|meet the scholars)/i.test(line))
      break
    if (
      /^(?:share\b|view all|search and apply|read also|download\b|home$|our work$)|share this opportunity/i.test(
        line,
      )
    )
      continue
    const status = /^(?:admissions|level of study|countries|personal circumstances)$/i.test(line)
    if ((status || line.endsWith('?')) && lines[i + 1] && !lines[i + 1].endsWith('?'))
      line += ' ' + lines[++i]

    // Include complete groups of numbered alternatives. If markup changes and
    // only one alternative is visible, skip the whole ambiguous group.
    if (/must meet one of the following.*:$/i.test(line)) {
      let items = 0
      while (/^\d+[.)] /.test(lines[i + 1] || '') && lines[i + 2]) {
        line += ' ' + lines[++i] + ' ' + lines[++i]
        items++
      }
      if (items < 2) continue
    } else if (/^you must:?$/i.test(line)) {
      let items = 0
      while (/^[a-z]/.test(lines[i + 1] || '')) {
        line += ' ' + lines[++i]
        items++
      }
      if (!items) continue
    }
    if (line.length < 10 || line.length > 650 || /https?:\/\/|(?:opens in a new tab)/i.test(line))
      continue
    if (!status && line.length < 45 && !/(?:\d{4}$|[.!]$)/.test(line)) continue
    let rank = 0
    if (
      /admissions? (?:open|closed)|no open scholarships|not accepting|deadline|registration|entrance exam|applications? (?:open|clos)/i.test(
        line,
      )
    )
      rank = 5
    else if (
      /eligib|requir|must\b|level of study|personal circumstances|scholars have|who (?:can|may) apply|academic year/i.test(
        line,
      )
    )
      rank = 4
    else if (/apply|application|submit|contact|tuition|scholarship|funded|cost-sharing/i.test(line))
      rank = 3
    else if (/programme?|initiative|university|institutions?|grant|foundation/i.test(line)) rank = 2
    if (rank && !candidates.has(line)) candidates.set(line, rank)
  }
  const passages: string[] = []
  let budget = 125
  for (const [line] of [...candidates].sort((a, b) => b[1] - a[1])) {
    const words = line.split(/\s+/).length
    if (words > budget) continue
    budget -= words
    passages.push(line)
    if (passages.length === 7) break
  }
  return passages
}

async function boundedHTML(response: Response) {
  const limit = 2_000_000
  if (
    response.status !== 200 ||
    response.redirected ||
    !response.body ||
    !/^text\/html(?:;|$)/i.test(response.headers.get('content-type') || '') ||
    Number(response.headers.get('content-length')) > limit
  ) {
    await response.body?.cancel()
    throw Error('unavailable')
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0,
    text = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) return text + decoder.decode()
      size += value.byteLength
      if (size > limit) throw Error('size')
      text += decoder.decode(value, { stream: true })
    }
  } finally {
    await reader.cancel()
  }
}

export async function loadPublicPage(id: string): Promise<PublicResult> {
  const source = publicPage(id)
  if (!source) throw Error('unknown')
  const response = await fetch(source.url, {
    headers: { Accept: 'text/html' },
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    credentials: 'omit',
    cache: 'no-store',
  })
  const page = readWebpage(await boundedHTML(response))
  if (!source.title.test(page.title)) throw Error('changed')
  return PublicResult.parse({
    title: page.title,
    // Cite the actual fetched resource, never a link supplied in its contents.
    url: source.url,
    published: page.published,
    retrieved: Date.now(),
    passages: publicPassages(page.text),
  })
}
