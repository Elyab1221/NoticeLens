// Private examples use loopback or the guarded release browser.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { base, selectLanguage } from './launch.mjs'
import { releaseBrowser } from './release-browser.mjs'
const { FELLOWSHIP_PDF, WORKSHOP_SCAN, RELEASE_MODE } = process.env
const { p, context, close } = await releaseBrowser(process.argv[2])
p.setDefaultTimeout(20000)
const btn = (name, root = p) => root.getByRole('button', { name, exact: true }).first()
const panel = p.locator('.analysis-scroll')
const facts = panel.locator('.fact')
const go = async (section) => {
  const tabs = p.locator('.categories')
  const sel = tabs.locator('select')
  if (await sel.isVisible()) await sel.selectOption({ label: section })
  else await btn(section, tabs).click()
}
const route = (hash) =>
  RELEASE_MODE
    ? p.evaluate((hash) => {
        location.hash = hash
      }, hash)
    : p.goto(base + '/#' + hash)
const errors = []
p.on('pageerror', (e) => errors.push(e.name))
p.on('request', (r) => {
  const u = new URL(r.url())
  if (u.protocol.startsWith('http') && (u.origin !== new URL(base).origin || r.method() === 'POST'))
    errors.push(r.method() + ' ' + u.hostname)
})
const capture = async (name) => p.screenshot({ path: 'test-results/edge-' + name + '.png' })
const calendar = async (label, control) => {
  const toggle = p.getByLabel(control, { exact: true })
  assert.equal(await toggle.isChecked(), false)
  const raw = []
  for (const enabled of [false, true, false]) {
    await toggle.setChecked(enabled)
    const [file] = await Promise.all([p.waitForEvent('download'), btn(label).click()])
    assert.match(file.suggestedFilename(), /\.ics$/)
    const text = readFileSync(await file.path(), 'utf8').replaceAll('\r\n ', '')
    const name = FELLOWSHIP_PDF
      ? 'East Africa Innovation Fellowship 2027 (Multi-Page Notice)'
      : 'Engineering Fellowship 2027'
    assert(text.includes('SUMMARY:' + (enabled ? name : 'NoticeLens') + ' · Deadline · 2027-08-10'))
    assert.equal(text.includes(name), enabled)
    assert.equal(text.match(/BEGIN:VEVENT/g)?.length, 1)
    assert(text.includes('CLASS:PRIVATE') && text.includes('DTSTART:20270810T205900Z'))
    assert.doesNotMatch(text, /fellowship@|example\.org|20270715|600-word/)
    assert.equal(text.match(/BEGIN:VALARM/g)?.length, 3)
    assert.match(text, /TRIGGER;VALUE=DATE-TIME:20270807T205900Z/)
    // Separate exports can cross a second when using the real device clock.
    const stamps = text.match(/^DTSTAMP:\d{8}T\d{6}Z$/gm)
    assert.equal(stamps?.length, 1)
    raw.push(text.replace(stamps[0], 'DTSTAMP:checked'))
  }
  assert.equal(raw[0], raw[2])
  assert.equal(raw[0].match(/UID:.+/)?.[0], raw[1].match(/UID:.+/)?.[0])
  return raw
}
const upload = async (file, lang) => {
  await route('new')
  await p.locator('input[type=file]').setInputFiles(file)
  if (lang) await p.locator('.scan-language select').selectOption(lang)
  await btn('Read document').click()
  await p.locator('.reader').waitFor({ timeout: 85000 })
}
try {
  // UTC is still November 15. Use a single local day for the entire flow,
  // including the relative weekday and the OCR past-date check.
  if (!RELEASE_MODE) await context.clock.setFixedTime(new Date('2026-11-16T00:01:00+03:00'))
  await upload(FELLOWSHIP_PDF || 'test-results/edge-fellowship.pdf')
  await p.locator('.reader canvas:visible').waitFor()
  await p.getByText('Rendering page…', { exact: true }).waitFor({ state: 'hidden' })
  const overview = await panel.innerText()
  assert.match(
    overview,
    /funds university tuition, laptop equipment, and mentorship for high-achieving secondary graduates/,
  )
  const first = await panel.locator('.fact.date').first().innerText()
  assert.match(first, /Final Submission Deadline: August 10, 2027 at 11:59 PM EAT\./)
  assert.match(first, /Page 3/)
  assert.doesNotMatch(overview, /Eligibility & Academic Requirements|Submission & Disclaimers/)
  await btn('Save offline').click()
  await p.locator('.doc-meta .saved').waitFor()
  await p.locator('.reader canvas:visible').waitFor()
  await capture('overview')
  await go('Requirements')
  const documents = panel
    .locator('section')
    .filter({ has: p.getByRole('heading', { name: 'Documents to prepare' }) })
    .locator('.fact')
  assert.equal(await documents.count(), 4)
  for (let i = 0; i < 4; i++)
    assert((await documents.nth(i).innerText()).startsWith(String(i + 1) + '. '))
  assert.match(await documents.last().innerText(), /Optional/)
  const essay = 'One 600-word essay describing a local community problem you want to solve.'
  assert((await documents.nth(2).innerText()).includes(essay))
  const contact =
    "Upload all documents to https://eastafricainnovation.example.org/apply or email fellowship@eastafricainnovation.example.org with subject 'EAIF 2027 Application'."
  const instruction = facts.filter({ hasText: 'fellowship@' })
  assert((await instruction.innerText()).includes(contact))
  assert.match(await instruction.innerText(), /Directly supported · Page 3/)
  assert.doesNotMatch(
    await panel.innerText(),
    /Eligibility & Academic Requirements|Submission & Disclaimers|How to Submit:/,
  )
  await go('Eligibility')
  const criteria = panel.locator('.criterion')
  const residency = criteria.filter({ hasText: 'Must reside in Ethiopia, Kenya, or Rwanda' })
  await residency.locator('select').selectOption('yes')
  assert.match(await residency.innerText(), /Meets requirement/)
  const gpa = criteria.filter({ hasText: 'Minimum GPA' })
  assert.match(
    await gpa.locator('legend').innerText(),
    /Minimum GPA of 3\.5\/4\.0 or equivalent 88% national exam score/,
  )
  assert.match(await gpa.innerText(), /Cannot determine/)
  const score = gpa.getByLabel('Your GPA on the same scale')
  const exam = gpa.getByLabel('Or enter your exam score (%)')
  const alternate = gpa.getByLabel('My GPA uses a different scale')
  const result = async (expected) =>
    assert.equal(await gpa.locator('.comparison b').innerText(), expected)
  assert.equal(await score.getAttribute('type'), 'number')
  assert.equal(Number(await score.getAttribute('max')), 4)
  await score.fill('4.2')
  await result('Cannot determine')
  assert.equal(await score.getAttribute('aria-invalid'), 'true')
  await score.fill('3.5')
  await result('Meets requirement')
  await alternate.check()
  assert(await score.isDisabled())
  await result('Cannot determine')
  await alternate.uncheck()
  await score.fill('3.49')
  await result('Cannot determine')
  assert.match(await gpa.innerText(), /GPA · Does not meet requirement/)
  await exam.fill('87')
  await result('Does not meet requirement')
  await exam.fill('88')
  await result('Meets requirement')
  await capture('eligibility')
  await btn('Save answers').click()
  await panel.getByText('Answers saved', { exact: true }).waitFor()
  console.log(
    'Numeric GPA boundaries, different scale, exam alternative and voluntary answers passed',
  )
  await go('Evidence')
  assert.doesNotMatch(
    await facts.allTextContents().then((a) => a.join(' ')),
    /Eligibility & Academic Requirements|Submission & Disclaimers|How to Submit:/,
  )
  for (const [needle, page] of [
    [essay, 2],
    [contact, 3],
  ]) {
    const fact = facts.filter({ hasText: needle })
    assert.equal(await fact.count(), 1)
    assert((await fact.innerText()).includes('Page ' + page))
    await fact.click()
    const mark = p.locator('.source-text mark')
    await mark.waitFor()
    await p.waitForFunction(
      (part) => document.querySelector('.source-text mark')?.textContent.includes(part),
      needle,
    )
    assert((await p.locator('.evidence-panel blockquote').innerText()).includes(needle))
  }
  await capture('email')
  await go('Dates')
  const events = panel.locator('.timeline .fact')
  assert.match(await events.filter({ hasText: 'under 22' }).innerText(), /Age cutoff/)
  assert.match(
    await events.filter({ hasText: 'Final Submission Deadline' }).innerText(),
    /Deadline · Upcoming/,
  )
  assert.equal(await events.filter({ hasText: 'Interview Dates' }).count(), 2)
  assert.equal(await btn('Export deadline (.ics)').count(), 1)
  const exports = await calendar('Export deadline (.ics)', 'Include title in calendar file')
  if (FELLOWSHIP_PDF) {
    const modal = p.getByRole('dialog')
    const dateAction = async (label) => {
      await btn(label, modal).click()
      await modal.waitFor({ state: 'hidden' })
    }
    const verifyExport = async (label, iso, phrase) => {
      const group = p.locator('.notice-alert-row').filter({ hasText: label })
      await group.waitFor()
      const [file] = await Promise.all([
        p.waitForEvent('download'),
        btn('Export deadline (.ics)', group).click(),
      ])
      const text = readFileSync(await file.path(), 'utf8').replaceAll('\r\n ', '')
      assert.match(text, phrase)
      assert(text.includes('DTSTART;VALUE=DATE:' + iso + '\r\n'))
      assert.equal(text.match(/BEGIN:VEVENT/g)?.length, 1)
      assert.equal(text.match(/BEGIN:VALARM/g)?.length, 3)
      assert.doesNotMatch(text, /eastafrica|fellowship@|600-word/i)
    }
    await btn('Confirm deadline').click()
    assert.match(await modal.locator('.date-source').innerText(), /Page 1/)
    assert.match(
      await modal.locator('blockquote').innerText(),
      /July 15, 2027 \(Hamle 1, 2019 E.C.\)/,
    )
    assert.equal(await modal.getByLabel('Custom Gregorian date').inputValue(), '')
    await capture('options')
    await dateAction('Use Gregorian date · 2027-07-15')
    await verifyExport('15 July 2027', '20270715', /Gregorian date chosen/)
    await btn('Change date').click()
    await dateAction('Use Ethiopian equivalent · 2027-07-08')
    await verifyExport('8 July 2027', '20270708', /Ethiopian date converted/)
    await btn('Change date').click()
    await modal.getByLabel('Custom Gregorian date').fill('2027-07-10')
    await dateAction('Use custom date')
    await verifyExport('10 July 2027', '20270710', /Custom reminder date chosen/)
    assert.match(
      await events.filter({ hasText: 'Hamle 1' }).innerText(),
      /Reminder date · 2027-07-10/,
    )
    await btn('Undo date choice').click()
    await dateAction('Undo date choice')
    await btn('Confirm deadline').waitFor()
    assert.equal(await p.locator('.notice-alert-row').count(), 1)
    console.log('Original PDF source, three date choices, separate ICS dates and Undo passed')
  }
  await route('settings')
  const all = await calendar(
    'Download calendar reminders',
    'Include notice titles in the calendar file',
  )
  assert.deepEqual(all, exports)
  console.log(
    'Fellowship overview, eligibility, packet, evidence, timeline and six downloaded calendar files passed',
  )
  await route('planner')
  await p.setViewportSize({ width: 360, height: 800 })
  const plan = p.locator('.plan-form')
  await plan
    .locator('textarea')
    .fill(
      '🚨 URGENT! የ2027 የትምህርት ዕድል - Register before Friday or Feb 14, 2027 at 2:30 PM! Bring ID & transcript.',
    )
  await btn('Create draft').click()
  assert.equal(
    await plan.getByRole('textbox', { name: 'Title', exact: true }).inputValue(),
    '🚨 URGENT! የ2027 የትምህርት ዕድል - Register',
  )
  const due = plan.locator('input[type=date]')
  const time = plan.getByRole('textbox', { name: 'Due time', exact: true })
  assert.equal(await due.inputValue(), '')
  assert.equal(await time.inputValue(), '')
  await plan.getByText(/Multiple dates found/).waitFor()
  await btn('Save reminder').click()
  assert.equal(await p.locator('.plan-row').count(), 0)
  const choices = plan.locator('.plan-choices button')
  assert.equal(await choices.count(), 2)
  await choices.nth(1).click()
  assert.equal(await due.inputValue(), '2027-02-14')
  assert.equal(await time.inputValue(), '14:30')
  await choices.first().click()
  if (RELEASE_MODE) {
    const friday = await due.inputValue()
    assert.equal(new Date(friday + 'T12:00Z').getUTCDay(), 5)
    assert.notEqual(friday, '2027-02-14')
  } else assert.equal(await due.inputValue(), '2026-11-20')
  assert.equal(await time.inputValue(), '')
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await plan.screenshot({ path: 'test-results/edge-planner.png' })
  await btn('Cancel', plan).click()
  await route('notice/example')
  await panel.locator('.fact.date b').first().waitFor()
  await selectLanguage(p, 'am')
  const localized = '15 ማርች 2027 እ.ኤ.አ.'
  assert.equal((await panel.locator('.fact.date b').first().innerText()).trim(), localized)
  assert.match(await panel.locator('.fact.date').first().innerText(), /15 March 2027/)
  await panel.locator('.fact.date').first().scrollIntoViewIfNeeded()
  await capture('amharic')
  await p.locator('.category-select select').selectOption('dates')
  assert.equal((await panel.locator('.timeline b').first().innerText()).trim(), localized)
  await selectLanguage(p, 'en')
  assert.equal((await panel.locator('.timeline b').first().innerText()).trim(), '15 March 2027')
  console.log('Mobile bilingual choices, time reset and localized Overview / Dates passed')
  await p.setViewportSize({ width: 1440, height: 940 })
  await upload(WORKSHOP_SCAN || 'test-results/edge-past.png', 'eng')
  await go('Dates')
  const scan = events.filter({ hasText: 'November 15, 2026' })
  assert.match(await scan.innerText(), /Past · Check source/)
  assert.match(await scan.innerText(), /OCR · check original/)
  assert.doesNotMatch(await scan.innerText(), /Directly supported/)
  await scan.click()
  await p.locator('.source-text mark').waitFor()
  await capture('scan')
  assert.deepEqual(errors, [])
  console.log('Scanned workshop is past with the OCR source check intact')
} catch (e) {
  await capture('failure').catch(() => {})
  throw e
} finally {
  await close()
}
