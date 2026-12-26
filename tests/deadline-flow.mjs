import { base, launch, choose, shot } from './launch.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const b = await launch()
const c = await b.newContext({
  viewport: { width: 1280, height: 850 },
  timezoneId: 'Africa/Addis_Ababa',
})
const p = await c.newPage()
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
const btn = (name, root = p) => root.getByRole('button', { name, exact: true }).first()
const click = async (name, root = p) => {
  const section = {
    Eligibility: 'eligibility',
    Requirements: 'prepare',
    Evidence: 'evidence',
    Dates: 'dates',
  }[name]
  const select = p.locator('.category-select select')
  if (section && (await select.isVisible())) await select.selectOption(section)
  else await btn(name, root).click()
}
const modal = p.getByRole('dialog')
const download = async (name) => {
  const [dl] = await Promise.all([p.waitForEvent('download'), click(name)])
  return readFileSync(await dl.path(), 'utf8').replaceAll('\r\n ', '')
}
const navigate = (h) =>
  p.evaluate((hash) => {
    location.hash = hash
  }, h)
const release = !base.endsWith(':3211')
p.setDefaultTimeout(14000)
p.setDefaultNavigationTimeout(60000)
try {
  await c.clock.setFixedTime(new Date('2027-03-01T08:00:00+03:00'))
  await p.goto(base + '/#new')
  await choose(p, 'wrapped.pdf')
  await p.locator('.reader').waitFor()
  await click('Eligibility')
  await p.getByLabel('Your average for the listed subjects (%)', { exact: true }).fill('85')
  await p.getByText('Meets requirement', { exact: true }).waitFor()
  await click('Save notice and answers')
  await p.locator('.doc-meta .saved').waitFor()
  await click('Requirements')
  const citizen = p.locator('.analysis-scroll .fact').filter({ hasText: 'Ethiopian citizens' })
  assert.equal(await citizen.count(), 1)
  await p.locator('.fact').filter({ hasText: 'Chemistry' }).first().click()
  await p.locator('.source-text mark').waitFor()
  assert.match(
    await p.locator('.source-text mark').innerText(),
    /85% in Mathematics, Physics, and Chemistry/,
  )
  await click('Evidence')
  assert.equal(await citizen.count(), 1)
  assert.equal(
    await p.locator('.analysis-scroll .fact').filter({ hasText: 'Apply online by' }).count(),
    1,
  )
  await click('Dates')
  const dates = p.locator('.timeline .fact')
  assert.match(await dates.first().innerText(), /March 15.*Megabit/)
  assert.match(await dates.nth(1).innerText(), /April 10/)
  await dates.first().click()
  assert.match(await p.locator('.source-text mark').innerText(), /Megabit 6, 2019 E.C./)
  await click('Add reminder')
  await modal.getByLabel('Local time').fill('13:30')
  await click('7 days before', modal)
  await click('Save reminder', modal)
  await btn('Edit reminder').waitFor()
  await p.reload()
  await p.locator('.reader').waitFor()
  await click('Dates')
  await click('Edit reminder')
  assert.equal(await modal.getByLabel('Local time').inputValue(), '13:30')
  await modal.getByLabel('Local time').fill('10:30')
  await click('Save reminder', modal)
  await p.locator('.notice-alert-row').filter({ hasText: '10:30' }).waitFor()
  const ics = await download('Export deadline (.ics)')
  assert.equal(ics.match(/BEGIN:VEVENT/g)?.length, 1)
  assert.equal(ics.match(/BEGIN:VALARM/g)?.length, 4)
  assert.match(ics, /DTSTART;VALUE=DATE:20270315/)
  assert.match(ics, /TRIGGER;VALUE=DATE-TIME:20270308T073000Z/)
  assert.doesNotMatch(ics, /Ethiopian Stem/)
  const notice = p.url().split('#')[1]
  await navigate('settings')
  const global = await download('Download calendar reminders')
  assert.equal(global, ics)
  if (release) {
    await p.waitForFunction(() => !!navigator.serviceWorker.controller)
    await c.setOffline(true)
  }
  await navigate(notice)
  await p.locator('.reader').waitFor()
  await click('Dates')
  await click('Remove reminder')
  await click('Cancel', modal)
  await btn('Edit reminder').waitFor()
  await click('Remove reminder')
  await click('Remove reminder', modal)
  await btn('Add reminder').waitFor()
  assert.doesNotMatch(await download('Export deadline (.ics)'), /BEGIN:VALARM/)
  await p.reload()
  await p.locator('.reader').waitFor()
  await click('Dates')
  await btn('Add reminder').waitFor()
  await p.setViewportSize({ width: 360, height: 780 })
  await click('Add reminder')
  assert.ok(await modal.evaluate((n) => n.scrollWidth <= n.clientWidth + 2))
  await click('Save reminder', modal)
  await btn('Edit reminder').waitFor()
  assert.equal((await download('Export deadline (.ics)')).match(/BEGIN:VEVENT/g)?.length, 1)
  assert.deepEqual(errors, [])
  console.log(
    'PDF reconstruction, unique citations, percent comparison, calendar match, persisted alert changes and both exports passed',
  )
} catch (e) {
  await shot(p, 'deadline-failure')
  throw e
} finally {
  await b.close()
}
