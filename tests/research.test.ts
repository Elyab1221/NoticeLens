import assert from 'node:assert/strict'
import test from 'node:test'
import { readWebpage } from '../lib/read-webpage'
import { analyzeLocal } from '../lib/analysis'
import {
  WebSource,
  researchFindings,
  requirementDifferences,
  searchTargets,
  suggestedSearch,
  website,
} from '../lib/research'
import { timelineFor } from '../lib/timeline'
const data = readWebpage(
  '<html><head><title>University &amp; School</title><link rel="canonical" href="https://university.example/program"><meta property="article:published_time" content="2027-01-01T00:00:00Z"></head><body><nav>bad</nav><main><script>alert(1)</script><p>Minimum GPA: 3.8.</p><p>Apply by 15 February 2027.</p><p>Submit your form online.</p></main></body></html>',
)
const source = WebSource.parse({ ...data, id: 'source', added: 3, type: 'unsure', origin: 'page' })
const notice = analyzeLocal(
  [
    {
      text: 'Bale University\nMerit Scholarship\nMinimum GPA: 3.5.\nApply by 14 February 2027.',
      ocr: false,
    },
  ],
  new File([''], 'notice.pdf'),
)
test('reads public metadata without executing markup or fabricating source details', () => {
  assert.equal(data.title, 'University & School')
  assert.equal(data.published, '2027-01-01')
  assert.equal(website(data.url), 'university.example')
  assert.doesNotMatch(data.text, /alert|bad/)
  assert.equal(readWebpage('<main>More information here.</main>').url, '')
  assert.throws(() => readWebpage('<script>no body content</script>'))
  for (const url of [
    'data:text/plain,hi',
    'javascript:alert(1)',
    'http://unsafe.example',
    'https://127.0.0.1',
    'https://abc@spoof.example',
  ]) {
    assert.equal(WebSource.safeParse({ ...source, url }).success, false)
  }
})
test('research isolates web conclusions, raises potential conflicts and uses public search identifiers', () => {
  const n = { ...notice, research: [source] }
  assert.equal(requirementDifferences(n).length, 1)
  const events = timelineFor(n)
  assert.equal(events.filter((e) => e.conflict).length, 2)
  assert.equal(events.find((e) => e.source === 'web')?.citation?.url, data.url)
  assert.ok(researchFindings(n).every((f) => data.text.includes(f.quote)))
  assert.equal(
    notice.facts.some((f) => f.quote.includes('3.8')),
    false,
  )
  assert.equal(researchFindings(notice).length, 0)
  const query = suggestedSearch({ ...n, title: 'Scholarship student@demo.example' })
  assert.doesNotMatch(query, /@/)
  assert.match(query, /Bale University/)
  assert.ok(searchTargets(query).every((q) => new URL(q.url).searchParams.get('q') === q.text))
})
