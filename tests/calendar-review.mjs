import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { base, launch } from './launch.mjs'
const b = await launch()
const c = await b.newContext({
  viewport: { width: 1280, height: 880 },
  timezoneId: 'Africa/Addis_Ababa',
})
await c.clock.setFixedTime(new Date('2027-03-01T08:00:00+03:00'))
const p = await c.newPage()
const errors = []
p.on('pageerror', (e) => errors.push(e.name))
p.setDefaultTimeout(16000)
const btn = (name, root = p) => root.getByRole('button', { name, exact: true }).first()
const modal = p.getByRole('dialog')
const go = async (hash) =>
  p.evaluate((hash) => {
    location.hash = hash
  }, hash)
const pair = 'March 15, 2027 (Megabit 6, 2019 E.C.)'
const conflict = pair.replace('6,', '7,')
const global = 'Download calendar reminders'
const download = async (name) => {
  const [dl] = await Promise.all([p.waitForEvent('download'), btn(name).click()])
  return readFileSync(await dl.path(), 'utf8').replaceAll('\r\n ', '')
}
async function paste(source) {
  await go('new')
  await btn('Paste notice text').click()
  await p.getByRole('textbox', { name: 'Notice text', exact: true }).fill(source)
  await btn('Analyze text').click()
  await p.locator('.reader').waitFor()
}
async function dates() {
  await btn('Dates and reminders').click()
  await btn('Reminders and calendar').click()
  await p.locator('#notice-alerts').waitFor()
}
try {
  await p.goto(base + '/#planner')
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  const title = p.locator('.plan-form input[maxlength="120"]')
  const date = p.locator('.plan-form input[type=date]')
  const input = p.locator('.plan-form textarea')
  const draft = async (text) => {
    await input.fill(text)
    await btn('Create draft').click()
  }
  await draft('[10:25] Ethiopian Stem Scholarship 2027. Deadline: ' + pair)
  assert.equal(await title.inputValue(), 'Ethiopian Stem Scholarship 2027')
  assert.equal(await date.inputValue(), '2027-03-15')
  await draft('[' + pair + '] Engineering award')
  assert.equal(await title.inputValue(), 'Engineering award')
  assert.equal(await date.inputValue(), '2027-03-15')
  await draft('Ethiopian Stem Scholarship 2027. Deadline: ' + pair + '...')
  assert.equal(await title.inputValue(), 'Ethiopian Stem Scholarship 2027')
  assert.equal(await date.inputValue(), '2027-03-15')
  await p.locator('.plan-dates').getByText('March 15, 2027', { exact: true }).waitFor()
  await p.locator('.plan-dates').getByText('Megabit 6, 2019 E.C.', { exact: true }).waitFor()
  await p.locator('.plan-form').screenshot({ path: 'test-results/calendar-draft.png' })
  const plan = await download('Export calendar event')
  assert.match(plan, /DTSTART:20270315T090000/)
  await btn('Save reminder').click()
  await p.locator('.plan-row').waitFor()
  await draft('Deadline: ' + conflict + '. Scholarship')
  assert.equal(await title.inputValue(), 'Scholarship')
  assert.equal(await date.inputValue(), '')
  await p
    .getByText(/dates disagree/)
    .first()
    .waitFor()
  await btn('Save reminder').click()
  assert.equal(await p.locator('.plan-row').count(), 1)
  await btn('Cancel', p.locator('.plan-form')).click()
  const dispute = 'Science Scholarship\nApplication deadline: ' + conflict + '.'
  await paste(dispute)
  await dates()
  assert.equal(await btn('Export deadline (.ics)').count(), 0)
  await btn('Confirm deadline').click()
  await btn('Save offline', modal).click()
  await btn('Cancel', modal).click()
  await p.locator('.doc-meta .saved').waitFor()
  const hash = new URL(p.url()).hash
  await go('settings')
  await btn(global).waitFor()
  assert.ok(await btn(global).isDisabled())
  await go(hash)
  await dates()
  await btn('Confirm deadline').click()
  await btn('Use Gregorian date · 2027-03-15', modal).click()
  await btn('Undo date choice').waitFor()
  const chosen = await download('Export deadline (.ics)')
  assert.match(chosen, /Gregorian date chosen on this device/)
  assert.match(chosen, /DTSTART;VALUE=DATE:20270315/)
  await go('settings')
  assert.equal(await download(global), chosen)
  const toggle = p.getByRole('switch', { name: 'Deadline reminders' })
  await toggle.click()
  const paused = await download(global)
  assert.doesNotMatch(paused, /BEGIN:VALARM/)
  assert.match(paused, /BEGIN:VEVENT/)
  await toggle.click()
  await c.setOffline(true)
  await go(hash)
  await p.reload()
  await dates()
  await btn('Change date').click()
  assert.match(
    await modal.locator('.date-source').innerText(),
    /March 15, 2027 \(Megabit 7, 2019 E.C.\)/,
  )
  const custom = modal.getByLabel('Custom Gregorian date')
  assert.equal(await custom.inputValue(), '')
  await btn('Use Ethiopian equivalent · 2027-03-16', modal).click()
  await p.locator('.notice-alert-row').getByText('16 March 2027', { exact: true }).waitFor()
  const converted = await download('Export deadline (.ics)')
  assert.match(converted, /Ethiopian date converted for this reminder/)
  assert.match(converted, /DTSTART;VALUE=DATE:20270316/)
  assert.doesNotMatch(converted, /DTSTART;VALUE=DATE:20270315/)
  await btn('Change date').click()
  await custom.fill('2027-02-28')
  assert(await btn('Use custom date', modal).isDisabled())
  await custom.fill('2027-03-20')
  await btn('Use custom date', modal).click()
  await p.locator('.notice-alert-row').getByText('20 March 2027', { exact: true }).waitFor()
  await p.reload()
  await dates()
  const manual = await download('Export deadline (.ics)')
  assert.match(manual, /DTSTART;VALUE=DATE:20270320/)
  assert.match(manual, /Custom reminder date chosen on this device/)
  assert.doesNotMatch(manual, /DTSTART;VALUE=DATE:2027031[56]/)
  await btn('Undo date choice').click()
  await btn('Undo date choice', modal).click()
  await btn('Confirm deadline').waitFor()
  assert.equal(await btn('Export deadline (.ics)').count(), 0)
  await go('settings')
  await btn(global).waitFor()
  assert.ok(await btn(global).isDisabled())

  await paste(
    'Research award\nApplication deadline: April 10, 2027.\nApply by ' +
      pair +
      '.\nSubmit by March 15, 2027.\nInterview date to be confirmed.',
  )
  const rows = p.locator('.analysis-scroll .date')
  assert.match(await rows.first().innerText(), /March 15/)
  await btn('Save offline').click()
  await p.locator('.doc-meta .saved').waitFor()
  await dates()
  await p.locator('.timeline').first().waitFor()
  assert.match(await p.locator('.timeline .date').first().innerText(), /March 15/)
  assert.match(await p.locator('.timeline').last().innerText(), /Interview date/)
  assert.equal(await p.locator('.notice-alert-row').count(), 2)
  await go('overview')
  assert.match(await p.locator('.deadline').first().innerText(), /March 15/)
  await go('planner')
  assert.match(await p.locator('.timeline .fact').first().innerText(), /March 15|2027-03-15/)
  await go('settings')
  const all = await download(global)
  assert.equal(all.match(/BEGIN:VEVENT/g)?.length, 2)
  assert.ok(all.indexOf('20270315') < all.indexOf('20270410'))
  assert.ok(all.includes('Megabit 6'))
  assert.doesNotMatch(all, /Research award|Ethiopian Stem|Megabit 7/)
  assert.deepEqual(errors, [])
  console.log(
    'Paired Planner draft, conflict consent, undo, offline order, duplicate-free calendar and silent export passed',
  )
} finally {
  await b.close()
}
