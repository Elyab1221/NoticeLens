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

test('only schema rejection retries with JSON mode and errors stay private', async () => {
  const original = globalThis.fetch
  const body = JSON.stringify({ action: 'translate', text: 'Hello', target: 'am' })
  const send = () =>
    POST(
      new Request('https://demo.example/api/gemini', {
        method: 'POST',
        body,
        headers: {
          host: 'demo.example',
          origin: 'https://demo.example',
          'content-type': 'application/json',
          'x-noticelens': 'consent',
          'content-length': String(body.length),
          'x-session-key': 'AQ.only-for-a-browser-test',
        },
      }),
    )
  try {
    let calls = 0
    const reject = (code: number, message: string) =>
      Response.json({ error: { code, message } }, { status: code })
    globalThis.fetch = async (url, options) => {
      calls++
      const request = await new Request(url, options).json()
      const config = request.generationConfig
      assert.equal(config.responseMimeType, 'application/json')
      if (calls === 1) {
        assert.ok(config.responseJsonSchema)
        assert.doesNotMatch(JSON.stringify(config.responseJsonSchema), /maxLength|minLength/)
        return reject(400, 'Response schema too complex')
      }
      assert.equal(config.responseJsonSchema, undefined)
      assert.match(JSON.stringify(request.systemInstruction), /translated/)
      return Response.json({
        candidates: [{ content: { role: 'model', parts: [{ text: '{"translated":"ሰላም"}' }] } }],
      })
    }
    assert.deepEqual(await (await send()).json(), { translated: 'ሰላም' })
    assert.equal(calls, 2)
    for (const [code, message, error] of [
      [400, 'API_KEY_INVALID', 'credentials'],
      [403, 'Restricted', 'permission'],
      [400, 'User location is not supported', 'region'],
      [400, 'Invalid argument', 'request'],
      [429, 'Quota', 'quota'],
    ] as const) {
      calls = 0
      globalThis.fetch = async () => {
        calls++
        return reject(code, message + ' private data')
      }
      assert.deepEqual(await (await send()).json(), { error })
      assert.equal(calls, 1)
    }
  } finally {
    globalThis.fetch = original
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
