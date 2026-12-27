import { launch, base, selectLanguage } from './launch.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
const b = await launch()
const c = await b.newContext({
  viewport: { width: 1280, height: 960 },
  timezoneId: 'Africa/Addis_Ababa',
  reducedMotion: 'reduce',
})
const p = await c.newPage()
p.setDefaultTimeout(18000)
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
const btn = (name) => p.getByRole('button', { name, exact: true })
const title = p.locator('.plan-form').getByRole('textbox', { name: 'Title', exact: true })
const date = p.locator('.plan-form input[type=date]')
const row = p.locator('.plan-row')
const capture = async (name) => {
  const buf = await p.screenshot({ fullPage: true })
  await sharp(buf)
    .resize(800)
    .toFile('test-results/plan-' + name + '.png')
}
try {
  await p.goto(base)
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  await p.locator('.plan-options button').last().click()
  await p
    .locator('.plan-example')
    .getByText(/Study room/)
    .first()
    .waitFor()
  await p.getByRole('link', { name: 'Open planner', exact: true }).click()
  await p.locator('.plan-form textarea').fill('Internet bill due 31 January 2030 at 6 pm, monthly')
  await btn('Create draft').click()
  assert.equal(await title.inputValue(), 'Internet bill')
  assert.equal(await date.inputValue(), '2030-01-31')
  assert.equal(
    await p
      .locator('.plan-form')
      .getByRole('textbox', { name: 'Due time', exact: true })
      .inputValue(),
    '18:00',
  )
  await btn('Save reminder').click()
  await row.waitFor()
  await capture('desktop')
  console.log('Created local reminder')
  await c.setOffline(true)
  await p.reload()
  await row.waitFor()
  await p.clock.setFixedTime(new Date('2030-01-30T18:05:00+03:00'))
  await p.evaluate(() => window.dispatchEvent(new Event('focus')))
  await p
    .locator('.reminder-banner')
    .getByText(/Due tomorrow/)
    .waitFor()
  await p.locator('.reminder-banner button').first().click()
  await p.locator('.dialog .reminder-list a').first().click()
  await btn('Mark complete · Internet bill').click()
  await p.locator('.reminder-banner').waitFor({ state: 'detached' })
  await btn('Undo').click()
  await row.getByText(/31 Jan 2030/).waitFor()
  await btn('Mark complete · Internet bill').click()
  await row.getByText(/28 Feb 2030/).waitFor()
  const [download] = await Promise.all([p.waitForEvent('download'), btn('Calendar').click()])
  const cal = readFileSync(await download.path(), 'utf8')
  assert(cal.includes('DTSTART:20300228T180000') && cal.includes('RRULE:FREQ=MONTHLY'))
  await btn('Edit').click()
  await title.fill('Phone bill')
  await btn('Save changes').click()
  await row.getByText('Phone bill').waitFor()
  await btn('Delete Phone bill').click()
  await btn('Delete reminder').click()
  await row.waitFor({ state: 'detached' })
  console.log('Offline save, reopen, complete, export, edit, delete passed')
  await p.evaluate(() => {
    const f = document.createElement('form')
    f.method = 'post'
    f.enctype = 'multipart/form-data'
    f.action = '/share'
    const t = document.createElement('input')
    t.name = 'text'
    t.value = 'Room booking on 2031-03-12 at 2:30 pm'
    f.append(t)
    document.body.append(f)
    f.submit()
  })
  await p.waitForFunction(
    () => document.querySelector('.plan-form input[type=date]')?.value === '2031-03-12',
  )
  assert.equal(await title.inputValue(), 'Room booking')
  assert.equal(await row.count(), 0)
  console.log('Offline share target POST and draft passed')
  await c.setOffline(false)
  await btn('Cancel').click()
  const img = await p.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1100
    canvas.height = 360
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 1100, 360)
    ctx.fillStyle = '#111'
    ctx.font = '48px Arial'
    ctx.fillText('Library membership renewal', 50, 110)
    ctx.fillText('Due 15 March 2030 at 14:00', 50, 220)
    return canvas.toDataURL().split(',')[1]
  })
  await p.evaluate(() => {
    const f = document.createElement('form')
    f.method = 'post'
    f.enctype = 'multipart/form-data'
    f.action = '/share'
    const input = document.createElement('input')
    input.type = 'file'
    input.name = 'attachment'
    f.id = 'share-test'
    f.append(input)
    document.body.append(f)
  })
  await p.locator('#share-test input').setInputFiles({
    name: 'renewal.png',
    mimeType: 'image/png',
    buffer: Buffer.from(img, 'base64'),
  })
  await p.evaluate(() => document.querySelector('#share-test').submit())
  await p.waitForFunction(
    () => document.querySelector('.plan-form textarea')?.value.length > 0,
    null,
    { timeout: 70000 },
  )
  console.log('OCR draft', await date.inputValue())
  assert.equal(await date.inputValue(), '2030-03-15')
  await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  for (const lang of ['en', 'am']) {
    await selectLanguage(p, lang)
    for (const width of [320, 375, 768, 1024, 1280]) {
      await p.setViewportSize({ width, height: 820 })
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        lang + width,
      )
      if (width === 375)
        await p.screenshot({ path: 'test-results/plan-' + lang + '.png', fullPage: true })
    }
    const issues = await p.evaluate(async () =>
      (
        await axe.run(document, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] },
        })
      ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    )
    console.log(lang, JSON.stringify(issues))
    assert.deepEqual(issues, [])
    await p.locator('.theme-toggle').click()
  }
  assert.deepEqual(errors, [])
  console.log('Planner checks passed')
} catch (e) {
  console.error(p.url(), (await p.locator('body').innerText()).slice(0, 600))
  await capture('error')
  throw e
} finally {
  await b.close()
}
