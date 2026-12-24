import test from 'node:test'
import assert from 'node:assert/strict'
import { Gemini } from '../lib/ai/provider'
import { InvalidResponse } from '../lib/ai/schemas'
import { POST } from '../app/api/gemini/route'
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
test('cross-origin, malformed and over-limit requests do not reach the SDK', async () => {
  const origin = 'https://demo.example'
  const request = (url: string, body: string, len = body.length) =>
    new Request(origin + '/api/gemini', {
      method: 'POST',
      body,
      headers: {
        host: 'demo.example',
        origin: url,
        'content-type': 'application/json',
        'x-noticelens': 'consent',
        'content-length': String(len),
      },
    })
  assert.equal((await POST(request('https://wrong.example', '{}'))).status, 403)
  assert.equal((await POST(request('null', '{}'))).status, 403)
  assert.equal((await POST(request(origin, 'bad'))).status, 400)
  assert.equal((await POST(request(origin, '{}', 9999999))).status, 413)
})
