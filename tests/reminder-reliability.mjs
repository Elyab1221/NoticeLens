// End-to-end regression on the actual built app. All files are generated
// fixtures. The profile is isolated and these tests never enable Web Push.
import { base, launch, selectLanguage } from './launch.mjs'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const browser = await launch(process.argv[2])
const c = await browser.newContext({
  locale: 'en-US',
  timezoneId: process.env.TEST_ZONE || 'Africa/Addis_Ababa',
  viewport: { width: 1280, height: 920 },
  reducedMotion: 'reduce',
})
const p = await c.newPage()
const zone = process.env.TEST_ZONE || 'Africa/Addis_Ababa'
const now = Date.parse('2027-03-13T10:40:00+03:00')
await c.clock.setFixedTime(new Date(now))
const btn = (name, root = p) => root.getByRole('button', { name, exact: true })
const go = (hash) =>
  p.evaluate((hash) => {
    location.hash = hash
  }, hash)
const modal = p.getByRole('dialog')
const bell = () => p.locator('.reminder-bell').click()
const close = async () => {
  await p.keyboard.press('Escape')
  await modal.waitFor({ state: 'hidden' })
}
const active = modal.locator('.reminder-list:not(.upcoming) > li:visible')
const next = modal.locator('.reminder-list.upcoming > li')
const clock = modal.getByRole('textbox', { name: 'Local time', exact: true })
const failures = []
p.on('pageerror', (e) => failures.push(e.name))
p.on('request', (r) => {
  if (r.method() === 'POST') failures.push('Unexpected external action')
})
p.setDefaultTimeout(11500)
const shot = async (name, loc = p) =>
  loc.screenshot({ path: 'test-results/reliability-' + name + '.png', animations: 'disabled' })
const noOverflow = async () =>
  assert(
    await p.evaluate(() =>
      [
        document.documentElement,
        ...document.querySelectorAll('.dialog,.clock-field,.analysis-scroll'),
      ].every((el) => el.scrollWidth <= el.clientWidth + 2),
    ),
    'horizontal overflow',
  )
async function save() {
  await btn('Save offline').first().click()
  await p.locator('.doc-meta .saved').waitFor()
  return new URL(p.url()).hash.split('/')[1]
}
async function download(name, root = p) {
  const [file] = await Promise.all([p.waitForEvent('download'), btn(name, root).click()])
  const raw = readFileSync(await file.path(), 'utf8')
  assert.match(file.suggestedFilename(), /\.ics$/)
  assert.ok(
    raw.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n') && raw.endsWith('END:VCALENDAR\r\n'),
  )
  assert.ok(raw.split('\r\n').every((l) => Buffer.byteLength(l) <= 75 && !l.includes('\n')))
  const ics = raw.replaceAll('\r\n ', '')
  const entries = ics.split('BEGIN:VEVENT\r\n').slice(1)
  assert(entries.length > 0)
  assert.equal(entries.length, ics.match(/END:VEVENT/g)?.length)
  const ids = entries.map((v) => v.match(/^UID:(.*)$/m)?.[1])
  assert(ids.every(Boolean))
  assert.equal(new Set(ids).size, ids.length)
  for (const event of entries) {
    assert.match(event, /^SUMMARY:.+$/m)
    assert.match(event, /^CLASS:PRIVATE$/m)
    assert.match(event, /^DESCRIPTION:.+$/m)
    assert.equal(event.match(/BEGIN:VALARM/g)?.length, event.match(/END:VALARM/g)?.length)
    for (const alarm of event.split('BEGIN:VALARM').slice(1)) {
      assert.match(alarm, /ACTION:DISPLAY\r\nDESCRIPTION:.+/)
    }
  }
  return ics
}
try {
  await p.goto(base + '/#new')
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  const upload = (name, file) =>
    p
      .locator('input[type=file]')
      .first()
      .setInputFiles({
        name,
        mimeType: 'application/pdf',
        buffer: readFileSync('test-results/' + file),
      })
  if (zone === 'Africa/Addis_Ababa') {
    await upload('one.pdf', 'scholarship.pdf')
    await btn('Read document').click()
    const id = await save()
    for (const name of ['one.pdf', 'renamed.pdf']) {
      await go('new')
      await upload(name, 'scholarship.pdf')
      await btn('Open existing notice', modal).waitFor()
      await shot('duplicate', modal)
      await btn('Open existing notice', modal).click()
      await p.locator('.doc-meta .saved').waitFor()
      assert.equal(new URL(p.url()).hash.split('/')[1], id)
    }
    await go('new')
    await upload('one.pdf', 'admission.pdf')
    await btn('Read document').click()
    assert.notEqual(await save(), id)
    console.log(
      'Byte-identical original/renamed PDF opens the same notice. Different bytes with the same name accepted.',
    )
    await bell()
    await active.first().waitFor()
    assert.equal(await active.count(), 1)
    await btn('Dismiss', active.first()).click()
    await btn('Undo', modal).waitFor()
    assert.equal(await active.count(), 0)
    await btn('Undo', modal).click()
    await btn('Snooze', active.first()).click()
    await btn('10 min', active.first()).click()
    await modal.getByText(/Snoozed until/).waitFor()
    await next.filter({ hasText: /Snoozed.*10:50/ }).waitFor()
    await close()
    await c.setOffline(true)
    await p.reload()
    await p.locator('.reader').waitFor()
    await bell()
    await next.filter({ hasText: /Snoozed.*10:50/ }).waitFor()
    assert.equal(await active.count(), 0)
    await c.clock.setFixedTime(new Date(now + 599999))
    await p.evaluate(() => window.dispatchEvent(new Event('focus')))
    assert.equal(await active.count(), 0)
    await c.clock.setFixedTime(new Date(now + 600000))
    await p.evaluate(() => window.dispatchEvent(new Event('focus')))
    await active.first().waitFor()
    await p.setViewportSize({ width: 320, height: 700 })
    await noOverflow()
    await shot('bell-mobile', modal)
    await btn('Mark as done', active.first()).click()
    await modal.locator('.bell-completed summary').waitFor()
    await close()
    await p.reload()
    await p.locator('.reader').waitFor()
    await bell()
    await modal.locator('.bell-completed summary').click()
    await btn('Reopen', modal).click()
    await active.first().waitFor()
    await active.first().getByRole('link').click()
    await p.locator('.notice-alert-row').waitFor()
    assert.equal(new URL(p.url()).hash, '#notice/' + id + '/dates')
    await bell()
    await btn('Dismiss', active.first()).click()
    await btn('Undo', modal).waitFor()
    await close()
    await p.reload()
    await p.locator('.notice-alert-row').waitFor()
    await bell()
    await next.first().waitFor()
    assert.equal(await active.count(), 0)
    await close()
    await c.setOffline(false)
    await p.setViewportSize({ width: 1280, height: 920 })
    console.log(
      'Offline Snooze, timed wake, completion, reopen, persistent dismissal, Undo, 320px Bell and navigation passed.',
    )
  }
  if (zone === 'Africa/Addis_Ababa') {
    await go('planner')
    const plan = p.locator('.plan-form')
    const dueTime = plan.getByRole('textbox', { name: 'Due time', exact: true })
    const task = p.locator('.plan-row').filter({ hasText: 'Annual renewal' })
    async function enter() {
      await plan.getByRole('textbox', { name: 'Title', exact: true }).fill('Annual renewal')
      await plan.locator('input[type=date]').fill('2027-03-13')
      await dueTime.fill('1230')
      assert.equal(await dueTime.inputValue(), '12:30')
      await plan.getByRole('combobox', { name: 'Repeat', exact: true }).selectOption('yearly')
      await btn('Save reminder', plan).click()
    }
    await enter()
    await task.waitFor()
    await enter()
    await p.getByText(/This task already exists/).waitFor()
    assert.equal(await task.count(), 1)
    await p.reload()
    await task.waitFor()
    await c.clock.setFixedTime(new Date('2027-03-13T12:31:00+03:00'))
    await p.evaluate(() => window.dispatchEvent(new Event('focus')))
    await bell()
    const current = active.filter({ hasText: 'Annual renewal' })
    await btn('Mark as done', current).click()
    await next
      .filter({ hasText: 'Annual renewal' })
      .getByText(/2028.*12:30/)
      .first()
      .waitFor()
    await btn('Undo', modal).click()
    await current.waitFor()
    await current.getByRole('link').click()
    await task
      .getByText(/2027.*12:30/)
      .first()
      .waitFor()
    await btn('Delete Annual renewal').click()
    await btn('Delete reminder', modal).click()
    await task.waitFor({ state: 'detached' })
    console.log(
      'Planner duplicate guard, numeric time entry and recurring task Bell completion and Undo passed.',
    )
  }
  await go('new')
  await btn('Paste notice text').click()
  await p
    .getByLabel('Notice text', { exact: true })
    .fill(
      [
        'University Admissions, Fees; Arts 2027',
        'Published on March 14, 2027.',
        'Applicants must be under 22 years old on March 15, 2027.',
        'Application deadline: March 15, 2027 at 5:00 PM EAT.',
        'Entrance examination on March 18, 2027 at 10:00 AM EAT.',
        'Interview on March 18, 2027 at 2:00 PM EAT.',
        'Orientation on April 1, 2027.',
        'Registration: April 3, 2027.',
        'Document submission: April 7, 2027.',
        'Workshop on April 8, 2027 at 5:00 PM CST.',
        'Tentative interview on April 10, 2027.',
      ].join('\n'),
    )
  await btn('Analyze text').click()
  const id = await save()
  await go('notice/' + id + '/dates')
  const group = p.locator('.notice-alert-row')
  await group.waitFor()
  const card = (text) => p.locator('.timeline li').filter({ hasText: text })
  assert.equal(await p.locator('.event-alert-row').count(), 5)
  for (const phrase of ['Published on', 'under 22', '5:00 PM CST', 'Tentative interview']) {
    assert.equal(await card(phrase).count(), 1)
    assert.equal(await btn('Add reminder', card(phrase)).count(), 0)
    assert.equal(
      await card(phrase)
        .getByText(/Export .*\.ics/)
        .count(),
      0,
    )
  }
  const time =
    zone === 'Africa/Addis_Ababa' ? '17:00' : zone === 'America/New_York' ? '10:00' : '23:00'
  assert.ok((await group.innerText()).includes(time))
  await group.scrollIntoViewIfNeeded()
  await shot('dates')
  await btn('Add reminder', group).click()
  assert.equal(await clock.inputValue(), time)
  const saveBtn = btn('Save reminder', modal)
  await shot('modal', modal)
  for (const width of [1280, 320]) {
    await p.setViewportSize({ width, height: 720 })
    const input = await clock.boundingBox(),
      save = await saveBtn.boundingBox()
    assert(save.y - input.y - input.height >= 16)
    await noOverflow()
    if (width === 320) await shot('modal-mobile', modal)
  }
  await clock.fill('25:75')
  assert(await saveBtn.isDisabled())
  await modal.getByText(/Use 24-hour time/).waitFor()
  await clock.fill('13:30')
  await saveBtn.click()
  await btn('Edit reminder', group).waitFor()
  const main = await download('Export deadline (.ics)', group)
  assert.match(main, /DTSTART:20270315T140000Z/)
  assert.match(main, /SUMMARY:NoticeLens · Application deadline · 2027-03-15/)
  assert.match(main, /DESCRIPTION:Application deadline · 2027-03-15 · 5:00 PM EAT/)
  assert.doesNotMatch(main, /Admissions|Fees|workshop/i)
  assert.ok(main.includes('\\n' + base + '/#notice/' + id + '/dates'))
  if (zone === 'Africa/Addis_Ababa') assert.match(main, /TRIGGER;VALUE=DATE-TIME:20270315T103000Z/)
  if (zone === 'America/New_York') assert.match(main, /TRIGGER;VALUE=DATE-TIME:20270315T173000Z/)

  await p.getByLabel('Include title in calendar file').check()
  const named = await download('Export deadline (.ics)', group)
  assert.match(named, /SUMMARY:University Admissions\\, Fees\\; Arts 2027 · Application deadline/)
  assert.equal(main.match(/UID:.+/)[0], named.match(/UID:.+/)[0])
  await p.getByLabel('Include title in calendar file').uncheck()
  const exam = card('Entrance examination')
  const interview = card('Interview on March')
  for (const row of [
    exam,
    interview,
    card('Orientation on'),
    card('Registration:'),
    card('Document submission:'),
  ]) {
    await row.getByText('Reminder off').waitFor()
    await btn('Add reminder', row).click()
    if ((await row.innerText()).includes('Orientation'))
      assert.equal(await clock.inputValue(), '09:00')
    await saveBtn.click()
    await btn('Edit reminder', row).waitFor()
  }
  const a = await download('Export event (.ics)', exam)
  const b = await download('Export event (.ics)', interview)
  assert.match(a, /DTSTART:20270318T070000Z/)
  assert.match(a, /SUMMARY:NoticeLens · Examination/)
  assert.match(b, /DTSTART:20270318T110000Z/)
  assert.match(b, /SUMMARY:NoticeLens · Interview/)
  assert.notEqual(a.match(/UID:.+/)[0], b.match(/UID:.+/)[0])
  const orientation = await download('Export event (.ics)', card('Orientation on'))
  assert.match(orientation, /DTSTART;VALUE=DATE:20270401/)
  assert.match(orientation, /No time stated/)
  const ambiguous = card('5:00 PM CST')
  await btn('Verify date', ambiguous).click()
  const verify = btn('Use Gregorian date · 2027-04-08', modal)
  assert(await verify.isDisabled())
  await modal.getByRole('textbox', { name: 'Verified local time' }).fill('15:10')
  await verify.click()
  await btn('Add reminder', ambiguous).waitFor()
  await ambiguous.getByText('Reminder off').waitFor()
  await btn('Undo date choice', ambiguous).click()
  await btn('Undo date choice', modal).click()
  await btn('Verify date', ambiguous).waitFor()
  await c.setOffline(true)
  await p.reload()
  await btn('Edit reminder', interview).click()
  await clock.fill('13:00')
  await saveBtn.click()
  await interview.getByText(/13:00/).first().waitFor()
  await btn('Remove reminder', interview).click()
  await btn('Remove reminder', modal).click()
  await btn('Add reminder', interview).waitFor()
  assert.doesNotMatch(await download('Export event (.ics)', interview), /BEGIN:VALARM/)
  await noOverflow()
  await go('settings/reminders')
  const global = await download('Download calendar reminders')
  assert.match(global, /DTSTART:20270318T070000Z/)
  assert.doesNotMatch(global, /DTSTART:20270318T110000Z/)
  await selectLanguage(p, 'am')
  await noOverflow()
  await p.locator('.schedule-form').scrollIntoViewIfNeeded()
  await shot('settings-am')
  assert.deepEqual(failures, [])
  console.log(
    'Passed',
    zone,
    'modal validation and spacing, verified times, title toggle, distinct events, review and offline calendar edits.',
  )
} catch (err) {
  console.log(
    'Screen',
    p.url().split('#')[1]?.split('/')[0],
    (await p.locator('body').innerText()).slice(-840),
  )
  await shot('failure').catch(() => {})
  throw err
} finally {
  await browser.close()
}
