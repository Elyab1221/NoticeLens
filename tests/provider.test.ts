import test from 'node:test'
import assert from 'node:assert/strict'
import { Gemini } from '../lib/ai/provider'
import { InvalidResponse } from '../lib/ai/schemas'
import { GET, POST } from '../app/api/gemini/route'
test('official SDK sends a structured response schema and rejects broken output', async () => {
  const original = globalThis.fetch
  let malformed = false
  const quote = 'Apply by 21 January 2027.'
  try {
    globalThis.fetch = async (url, options) => {
      const req = new Request(url, options)
      const body = await req.json()
      assert.equal(body.generationConfig.responseMimeType, 'application/json')
      assert.ok(body.generationConfig.responseJsonSchema.properties.facts)
      const payload = {
        title: 'Notice',
        summary: quote,
        explanation: quote,
        category: 'Notice',
        facts: [
          {
            kind: 'date',
            quote,
            page: 1,
            value: '21 January 2027',
            optional: false,
            note: '',
            uncertain: false,
          },
        ],
        missing: [],
      }
      return Response.json({
        candidates: [
          {
            content: {
              role: 'model',
              parts: [{ text: malformed ? '?' : JSON.stringify(payload) }],
            },
          },
        ],
      })
    }
    const provider = new Gemini('test-fixture-only')
    const analysis = await provider.analyzeDocument([quote], 'en')
    assert.equal(analysis.facts[0].iso, '2027-01-21')
    malformed = true
    await assert.rejects(() => provider.analyzeDocument([quote], 'en'), InvalidResponse)
  } finally {
    globalThis.fetch = original
  }
})
test('student routes reject legacy clients without reading headers, credentials or documents', async () => {
  for (const endpoint of [GET, POST]) {
    const unreadable = new Proxy(
      {},
      {
        get() {
          throw new Error('Unexpected request access')
        },
      },
    )
    const response = Reflect.apply(endpoint, null, [unreadable]) as Response
    assert.equal(response.status, 410)
    assert.match(response.headers.get('cache-control') ?? '', /no-store/)
    assert.match((await response.json()).error, /on-device reader/)
  }
})

test('Grade 12 questions use document passages and never promote unsupported eligibility', async () => {
  const original = globalThis.fetch
  const question = 'can i register if i am grade 12'
  const quote = 'Applicants must have completed secondary school.'
  const pages = ['Registration', quote]
  let answer = 'You must have completed secondary school.'
  let passageIds = [2]
  try {
    globalThis.fetch = async (url, options) => {
      const body = await new Request(url, options).json()
      const data = JSON.parse(body.contents[0].parts[0].text)
      assert.equal(data.question, question)
      assert.deepEqual(data.passages[1], { id: 2, text: quote })
      return Response.json({
        candidates: [
          { content: { role: 'model', parts: [{ text: JSON.stringify({ answer, passageIds }) }] } },
        ],
      })
    }
    const provider = new Gemini('test-fixture-only')
    const ask = () => provider.answerQuestion(pages, question, 'en')
    const sources = [{ quote, page: 2 }]
    assert.deepEqual(await ask(), { answer, sources })
    answer = 'Yes, all Grade 12 students are eligible.'
    assert.deepEqual(await ask(), { answer: '', sources })
    passageIds = [99]
    assert.deepEqual(await ask(), { answer: '', sources: [] })
    passageIds = []
    assert.deepEqual(await ask(), { answer: '', sources: [] })
  } finally {
    globalThis.fetch = original
  }
})
