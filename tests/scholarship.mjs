// Supply the original scholarship fixture locally. The PDF is never committed.
import { base, launch } from './launch.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
const file = process.env.NOTICE_PDF
assert.ok(file, 'Set NOTICE_PDF to the original scholarship PDF')
assert.ok(
  ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(base).hostname),
  'Run the original fixture on a local server',
)
const browser = await launch(process.argv[2])
const context = await browser.newContext({
  viewport: { width: 1440, height: 940 },
  timezoneId: 'Africa/Addis_Ababa',
})
const p = await context.newPage()
p.setDefaultTimeout(24000)
const errors = []
p.on('pageerror', (e) => errors.push(e.name))
p.on('request', (r) => {
  const u = new URL(r.url())
  if (u.protocol.startsWith('http') && (u.origin !== new URL(base).origin || r.method() === 'POST'))
    errors.push(r.method() + ' ' + u.hostname)
})
const btn = (name, root = p) => root.getByRole('button', { name, exact: true }).first()
const panel = p.locator('.analysis-scroll')
const tabs = p.locator('.categories')
const go = async (name) => {
  const select = tabs.locator('select')
  if (await select.isVisible()) await select.selectOption({ label: name })
  else await btn(name, tabs).click()
}
const grant =
  'The Ethiopian STEM Scholars Program 2027 provides full tuition and a monthly stipend of 5,000 ETB to outstanding Grade 11 and Grade 12 students across Ethiopia.'
const grade = 'Minimum cumulative average of 85% in Mathematics, Physics, and Chemistry'
const citizen = 'Must be an Ethiopian citizen currently enrolled in Grade 11 or Grade 12'
const submit = 'Submit all documents as a single PDF to apply@ethiopiastem.org before the deadline.'
const fact = (needle) => panel.locator('.fact').filter({ hasText: needle })
const checkEvidence = async (needle, mobile = false) => {
  const item = fact(needle)
  assert.equal(await item.count(), 1)
  assert.match(await item.innerText(), /Directly supported · Page 1/)
  const text = await item.locator('.fact-main > span[lang]').innerText()
  await item.click()
  await p.locator('.evidence-panel').waitFor()
  assert.equal(await p.locator('.evidence-panel blockquote').innerText(), text)
  if (mobile) await btn('View highlighted passage').click()
  const mark = p.locator('.source-text mark')
  await mark.waitFor()
  assert.equal(await mark.innerText(), text)
  assert.equal(
    await mark.evaluate((el) => {
      const r = el.getBoundingClientRect(),
        frame = el.closest('.sheet-scroll').getBoundingClientRect()
      return r.bottom > frame.top && r.top < frame.bottom
    }),
    true,
  )
  if (mobile) {
    const [saved] = await Promise.all([
      p.waitForEvent('download'),
      p.getByRole('link', { name: 'Download original', exact: true }).click(),
    ])
    assert.equal(saved.suggestedFilename(), basename(file))
    assert.ok(
      readFileSync(await saved.path()).equals(readFileSync(file)),
      'The offline file changed',
    )
    await btn('Analysis', p.locator('.phone-mode')).click()
  }
}
const download = async (label) => {
  const [dl] = await Promise.all([p.waitForEvent('download'), btn(label).click()])
  assert.match(dl.suggestedFilename(), /\.ics$/)
  return readFileSync(await dl.path(), 'utf8').replaceAll('\r\n ', '')
}
try {
  await context.clock.setFixedTime(new Date('2027-03-01T08:00:00+03:00'))
  await p.goto(base + '/#new')
  await p.locator('input[type=file]').setInputFiles(file)
  await btn('Read document').click()
  await p.locator('.reader').waitFor()
  await p.locator('.reader canvas:visible').waitFor()
  assert.ok((await panel.innerText()).includes(grant))
  assert.equal(await fact(grade).count(), 1)
  await p.screenshot({ path: 'test-results/scholarship-overview.png' })
  await go('Eligibility')
  assert.ok((await panel.innerText()).includes(grade))
  await p.getByLabel('Your average for the listed subjects (%)', { exact: true }).fill('84')
  await p.getByText('Does not meet requirement', { exact: true }).waitFor()
  await p.getByLabel('Your average for the listed subjects (%)', { exact: true }).fill('85')
  await p.getByText('Meets requirement', { exact: true }).waitFor()
  await btn('Save notice and answers').click()
  await p.locator('.doc-meta .saved').waitFor()
  const savedURL = p.url()
  await go('Requirements')
  assert.equal(await fact('Ethiopian citizen').count(), 1)
  assert.equal(await fact(grade).count(), 1)
  await go('Evidence')
  for (const quote of [grant, citizen, grade, submit]) await checkEvidence(quote)
  assert.equal(await fact('of 5,000 ETB').count(), 1)
  assert.equal(await fact('Ethiopian citizen').count(), 1)
  assert.equal(await fact('apply@').count(), 1)
  await p.screenshot({ path: 'test-results/scholarship-evidence.png' })
  await go('Dates')
  const dates = await panel.locator('.timeline .fact').allTextContents()
  assert.deepEqual(
    dates.map((d) => d.match(/(?:January|March|April) \d+, 2027/)?.[0]),
    ['January 10, 2027', 'March 15, 2027', 'April 10, 2027', 'April 25, 2027'],
  )
  await btn('Add reminder').click()
  const dialog = p.getByRole('dialog')
  assert.equal(await dialog.getByLabel('Local time').inputValue(), '17:00')
  await dialog.getByLabel('Local time').fill('11:35')
  await btn('Save reminder', dialog).click()
  await btn('Edit reminder').waitFor()
  await btn('Edit reminder').click()
  await dialog.getByLabel('Local time').fill('14:15')
  await btn('Save reminder', dialog).click()
  await btn('Edit reminder').waitFor()
  const ics = await download('Export deadline (.ics)')
  assert.match(ics, /DTSTART:20270315T140000Z/)
  assert.match(ics, /TRIGGER;VALUE=DATE-TIME:20270315T111500Z/)
  assert.equal(ics.match(/BEGIN:VEVENT/g)?.length, 1)
  await p.screenshot({ path: 'test-results/scholarship-dates.png' })
  await p.goto(base + '/#settings')
  const all = await download('Download calendar reminders')
  assert.equal(ics, all)
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await p.setViewportSize({ width: 360, height: 800 })
  await p.goto(savedURL)
  await p.reload()
  await p.locator('.reader').waitFor()
  await go('Evidence')
  await checkEvidence(grade, true)
  await p.screenshot({ path: 'test-results/scholarship-mobile.png' })
  await go('Dates')
  await btn('Edit reminder').click()
  assert.equal(await dialog.getByLabel('Local time').inputValue(), '14:15')
  await btn('Cancel', dialog).click()
  await btn('Remove reminder').click()
  await btn('Remove reminder', dialog).click()
  await btn('Add reminder').waitFor()
  assert.doesNotMatch(await download('Export deadline (.ics)'), /BEGIN:VALARM/)
  // Re-open an older record from this PDF with its original line breaks, a
  // missing threshold, and overlapping findings. Use a separate browser DB.
  await p.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const open = indexedDB.open('noticelens')
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(open.error)
    })
    await new Promise((resolve, reject) => {
      const tx = db.transaction('notices', 'readwrite')
      const notices = tx.objectStore('notices')
      const req = notices.getAll()
      req.onsuccess = () => {
        const [n] = req.result
        const page = n.pages[0]
        page.text = page.rawText
        delete page.positions
        delete page.rawText
        const lines = page.text.split('\n')
        const fragment = lines.find((l) => l.startsWith('of '))
        const citizen = lines.find((l) => l.includes('Ethiopian citizen'))
        const email = lines.find((l) => l.includes('apply@'))
        const item = (kind, quote) => ({ kind, page: 1, quote, value: quote })
        n.facts = n.facts.filter((f) => f.kind !== 'eligibility' && f.kind !== 'purpose')
        n.facts.push(
          item('eligibility', fragment),
          item('eligibility', citizen),
          item('requirement', citizen.slice(2)),
          { ...item('unclear', email), uncertain: true },
        )
        notices.put(n)
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  })
  await p.reload()
  await p.locator('.reader').waitFor()
  assert.equal(await fact(grade).count(), 1)
  await go('Eligibility')
  assert.equal(
    await p.getByLabel('Your average for the listed subjects (%)', { exact: true }).inputValue(),
    '85',
  )
  await go('Requirements')
  assert.equal(await fact(grade).count(), 1)
  assert.equal(await fact('Ethiopian citizen').count(), 1)
  await go('Evidence')
  assert.equal(await fact('of 5,000 ETB').count(), 1)
  assert.equal(await fact(grant).count(), 1)
  assert.equal(await fact('Ethiopian citizen').count(), 1)
  await checkEvidence(submit, true)
  await checkEvidence(grade, true)
  assert.equal(await fact('apply@').count(), 1)
  assert.deepEqual(errors, [])
  console.log(
    'Original PDF, eligibility, quotes, evidence, date order, both exports and offline mobile flow passed',
  )
} finally {
  await browser.close()
}
