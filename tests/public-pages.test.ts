import assert from 'node:assert/strict'
import test from 'node:test'
import { GET } from '../app/api/research/route'
import { analyzeLocal, compact } from '../lib/analysis'
import { readWebpage } from '../lib/read-webpage'
import { publicPages, suggestPage, PublicResult } from '../lib/public-pages'
import { loadPublicPage, publicPassages } from '../lib/load-public-page'
import { sourceLines } from '../lib/research'

const request = (q: string) => new Request('https://notice.example/api/research?' + q)
const html = (text: string) =>
  new Response(text, { headers: { 'content-type': 'text/html; charset=utf-8' } })
const content =
  '<html><head><title>University of Gondar | Test</title><link rel="canonical" href="https://other.example/"></head><body><main><time class="entry-date published" datetime="2026-08-10T10:30:00Z"></time><p>Admissions</p><p>Closed</p><table><tr><td>Registration</td><td>16 September 2028</td></tr></table></main></body></html>'
test('only fixed pages can be fetched, without notice data, redirects or cookies', async (t) => {
  const spy = t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, publicPages[0].url)
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'error')
    assert.equal(options.cache, 'no-store')
    assert.deepEqual(options.headers, { Accept: 'text/html' })
    return html(content)
  })
  for (const q of [
    '',
    'page=unknown',
    'page=gondar&file=abc',
    'page=gondar&page=gondar',
    'page=https://other.example/',
  ]) {
    assert.equal((await GET(request(q))).status, 400)
  }
  const foreign = request('page=gondar')
  foreign.headers.set('sec-fetch-site', 'cross-site')
  assert.equal((await GET(foreign)).status, 403)
  assert.equal(spy.mock.callCount(), 0)
  const [a, b] = await Promise.all([GET(request('page=gondar')), GET(request('page=gondar'))])
  assert.equal(a.status, 200)
  assert.match(a.headers.get('cache-control') || '', /no-store/)
  const data = PublicResult.parse(await a.json())
  assert.equal(data.url, publicPages[0].url)
  assert.equal(data.published, '2026-08-10')
  assert.deepEqual(await b.json(), data)
  assert.deepEqual(data.passages, ['Admissions Closed', 'Registration 16 September 2028'])
  assert.equal(spy.mock.callCount(), 1)
})
test('rejects wrong content types, errors, oversized streams, changed titles and empty pages', async (t) => {
  let incoming: Response
  t.mock.method(globalThis, 'fetch', async () => incoming)
  for (const response of [
    new Response(content),
    new Response(content, { status: 503, headers: { 'content-type': 'text/html' } }),
    html('x'.repeat(2_000_001)),
    html(content.replace('University of Gondar', 'An unrelated page')),
    html('<title>University of Gondar</title><body>Subscribe for updates</body>'),
  ]) {
    incoming = response
    await assert.rejects(() => loadPublicPage('gondar'))
  }
  incoming = html(content)
  const reply = await GET(request('page=erasmus'))
  assert.equal(reply.status, 502)
  assert.deepEqual(await reply.json(), { error: 'unavailable' })
})
test('suggestions are conservative and adjacent alternatives remain a single quote', () => {
  const notice = (text: string) =>
    analyzeLocal([{ text, ocr: false }], new File([''], 'notice.pdf'))
  assert.equal(suggestPage(notice('University of Gondar\nScholarship notice'))?.id, 'gondar')
  assert.equal(suggestPage(notice('University of Gondar\nErasmus Mundus')), undefined)
  assert.equal(suggestPage(notice('School announcement')), undefined)
  const prose =
    'Open scholarships\nThere are no open scholarships this month.\nWho can apply?\nApplicants must meet one of the following criteria:\n1. Students\nCurrently registered students.\n2. Graduates\nRecent graduates.\nLatest from the University\nOther scholarship deadline 10 June 2018.'
  const quotes = publicPassages(prose)
  assert.equal(quotes.length, 2)
  assert.doesNotMatch(quotes.join(' '), /2018|^Open scholarships/)
  assert.ok(quotes.every((q) => compact(prose).includes(q)))
  assert.ok(quotes.some((q) => q.includes('students.') && q.includes('graduates.')))
  assert.deepEqual(
    sourceLines({
      id: 'p',
      added: 1,
      origin: 'provider-page',
      type: 'provider',
      ...readWebpage(content),
      text: quotes.join('\n'),
    }),
    quotes,
  )
})
