import { launch, base, shot } from './launch.mjs'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

// Use an isolated browser profile with the pre-accounts Dexie v4 stores.
// No code from the upgraded app runs until after the old data is written.
const browser = await launch()
const c = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const p = await c.newPage()
p.setDefaultTimeout(15000)
const problems = []
const network = []
p.on('pageerror', (e) => problems.push(e.message))
p.on('request', (r) => {
  if (r.method() === 'POST' || r.url().includes('/api/research')) network.push(r.method())
})
try {
  await p.goto(base + '/mark.svg')
  const bytes = readFileSync('test-results/scholarship.pdf')
  await p.evaluate(
    (encoded) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('noticelens', 40)
        open.onerror = () => reject(open.error)
        open.onupgradeneeded = () => {
          const db = open.result
          const notices = db.createObjectStore('notices', { keyPath: 'id' })
          notices.createIndex('created', 'created')
          const reminders = db.createObjectStore('reminders', { keyPath: 'id' })
          reminders.createIndex('noticeId', 'noticeId')
          db.createObjectStore('delivery', { keyPath: 'id' })
          const tasks = db.createObjectStore('tasks', { keyPath: 'id' })
          const now = Date.now()
          const id = '1bfc90ed-1062-4061-bdba-8c64275534a9'
          const file = new File(
            [Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))],
            'saved-scholarship.pdf',
            { type: 'application/pdf' },
          )
          const quote = 'Submit your transcript and a recommendation letter.'
          const condition = 'Students must have a minimum GPA of 3.5.'
          notices.put({
            id,
            title: 'University Scholarship Notice',
            category: 'Scholarship',
            language: 'en',
            created: now,
            pages: [
              { text: 'University Scholarship Notice\n' + condition, ocr: false },
              { text: quote, ocr: false },
            ],
            original: file,
            facts: [
              { page: 1, kind: 'eligibility', quote: condition, value: condition },
              { page: 2, kind: 'document', quote, value: quote },
            ],
            checked: ['2|' + quote],
            translations: [
              {
                page: 2,
                target: 'am',
                original: quote,
                translated: 'የውጤት መግለጫዎንና የምስክር ደብዳቤ ያቅርቡ።',
              },
            ],
          })
          tasks.put({
            id: 'task-123',
            title: 'Pick up certificate',
            date: '2028-06-21',
            time: '10:30',
            lead: 30,
            repeat: 'once',
            updated: now,
          })
          reminders.put({ id: 'old', noticeId: id, dismissed: true })
        }
        open.onsuccess = () => {
          open.result.close()
          resolve()
        }
      }),
    bytes.toString('base64'),
  )
  await p.goto(base + '/#opportunities')
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  await p.locator('.opportunity-row').waitFor()
  const status = p.getByLabel('Application status')
  assert.equal(await status.inputValue(), 'saved')
  await c.setOffline(true)
  await status.selectOption('preparing')
  await p.waitForFunction(
    () => document.querySelector('.stage-select select')?.value === 'preparing',
  )
  await p.locator('.opportunity-row .roadmap-link').click()
  await p.locator('.task.done').waitFor()
  assert.match(await p.locator('.task.done').innerText(), /recommendation letter/)
  await p.locator('.reader canvas:visible').waitFor()
  await p.reload()
  await p.locator('.reader canvas:visible').waitFor()
  const result = await p.evaluate(async () => {
    const db = await new Promise((accept, reject) => {
      const open = indexedDB.open('noticelens')
      open.onsuccess = () => accept(open.result)
      open.onerror = () => reject(open.error)
    })
    const names = ['notices', 'reminders', 'tasks', 'links']
    const tx = db.transaction(names)
    const [records, reminders, tasks, links] = await Promise.all(
      names.map(
        (n) =>
          new Promise((accept, reject) => {
            const r = tx.objectStore(n).getAll()
            r.onsuccess = () => accept(r.result)
            r.onerror = () => reject(r.error)
          }),
      ),
    )
    const current = records[0]
    db.close()
    return {
      version: db.version,
      records: records.length,
      links: links.length,
      filename: current.original.name,
      size: current.original.size,
      translated: current.translations[0].translated,
      task: tasks[0].title,
      receipt: reminders.find((r) => r.id === 'old')?.dismissed,
      stage: current.opportunity.stage,
      owner: current.owner,
    }
  })
  assert.deepEqual(result, {
    version: 50,
    records: 1,
    links: 0,
    filename: 'saved-scholarship.pdf',
    size: bytes.length,
    translated: 'የውጤት መግለጫዎንና የምስክር ደብዳቤ ያቅርቡ።',
    task: 'Pick up certificate',
    receipt: true,
    stage: 'preparing',
    owner: undefined,
  })
  // Simulate a cached shell from a release with old sign-in headers.
  await p.evaluate(async () => {
    const name = (await caches.keys()).find((k) => k.startsWith('notice-lens-shell-'))
    const cache = await caches.open(name)
    const shell = await cache.match('/')
    const headers = new Headers(shell.headers)
    headers.set('x-test-old-policy', '1')
    await cache.put('/', new Response(await shell.blob(), { headers }))
  })
  const offlineShell = await p.reload()
  assert.equal(offlineShell.headers()['x-test-old-policy'], '1')
  await c.setOffline(false)
  const onlineShell = await p.reload()
  assert.ok(onlineShell.ok())
  assert.equal(onlineShell.headers()['x-test-old-policy'], undefined)
  assert.deepEqual(problems, [])
  assert.deepEqual(network, [])
  console.log(
    'Browser upgrade from Dexie v4 preserves guest file, translation, task, checklist, reminder receipt and offline changes without linking',
  )
} catch (e) {
  await shot(p, 'upgrade-failure').catch(() => {})
  throw e
} finally {
  await browser.close()
}
