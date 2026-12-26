import { launch, base, shot } from './launch.mjs'
import assert from 'node:assert/strict'
const b = await launch()
const c = await b.newContext({ viewport: { width: 1280, height: 850 } })
const p = await c.newPage()
const errors = [],
  posts = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('request', (r) => {
  if (r.method() === 'POST' && r.url().includes('/api/')) posts.push(r.url())
})
const btn = (name) => p.getByRole('button', { name, exact: true }).first()
const section = async (id, label) => {
  const select = p.locator('.category-select select')
  if (await select.isVisible()) await select.selectOption(id)
  else await btn(label).click()
}
const notice =
  'STEM Scholarship Notice\nApplicants must be Ethiopian citizens.\nMinimum cumulative average of 85% in Mathematics, Physics, and Chemistry\nSubmit your transcript.\nDeadline: March 15, 2027 (Megabit 6, 2019 E.C.).'
const noPage = async () =>
  assert.doesNotMatch(
    await p.locator('.reader').innerText(),
    /Page\s*[0-9]|1 page|· 1 \/ 1|on another device/i,
  )
p.setDefaultTimeout(14000)
p.setDefaultNavigationTimeout(60000)
try {
  await p.goto(base + '/#new')
  await btn('Paste notice text').click()
  const input = p.getByRole('textbox', { name: 'Notice text', exact: true })
  await btn('Analyze text').click()
  await p.getByText('Paste the notice before analyzing it.').waitFor()
  await input.fill('  123  ')
  await btn('Analyze text').click()
  await p.getByText(/at least five letters/).waitFor()
  await input.fill('a'.repeat(120001))
  await btn('Analyze text').click()
  await p.getByText(/text is too long/).waitFor()
  await btn('Clear text').click()
  assert.equal(await input.inputValue(), '')
  await input.fill(notice)
  await p.locator('nav a[href="#settings"]').click()
  await p.getByText('Continue pasted notice').click()
  assert.equal(await input.inputValue(), notice)
  await btn('Analyze text').click()
  await p.locator('.reader').waitFor()
  await noPage()
  assert.equal(await p.locator('.source-text').textContent(), notice)
  await btn('Save offline').click()
  await p.locator('.doc-meta .saved').waitFor()
  await section('eligibility', 'Eligibility')
  await p.getByLabel('Your average for the listed subjects (%)', { exact: true }).waitFor()
  await noPage()
  await section('prepare', 'Requirements')
  await p.locator('.fact').filter({ hasText: 'citizens' }).first().click()
  assert.match(await p.locator('.evidence-panel').innerText(), /User-provided text/)
  assert.match(await p.locator('.source-text mark').innerText(), /Ethiopian citizens/)
  await noPage()
  await section('translate', 'Translation')
  await p
    .getByRole('button', { name: /Add my translation|Review offline translation/ })
    .first()
    .click()
  await p.locator('.translation textarea').first().waitFor()
  await noPage()
  await section('tasks', 'Checklist')
  await p.locator('.task input').first().check()
  await p.locator('.task.done').waitFor()
  await noPage()
  if (!base.endsWith(':3211')) {
    await p.waitForFunction(() => !!navigator.serviceWorker.controller)
    await c.setOffline(true)
  }
  await p.reload()
  await p.locator('.reader').waitFor()
  await section('dates', 'Dates')
  await p.locator('.timeline .fact').first().click()
  assert.match(await p.locator('.source-text mark').innerText(), /Megabit/)
  await noPage()
  await p.setViewportSize({ width: 360, height: 740 })
  await p.locator('.phone-mode button').last().click()
  assert.equal(await p.locator('.source-text').textContent(), notice)
  await noPage()
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
  assert.deepEqual(errors, [])
  assert.deepEqual(posts, [])
  console.log(
    'Text validation, navigation, exact source, no page numbers, translation, checklist, dates and mobile passed',
  )
} catch (e) {
  await shot(p, 'paste-failure')
  throw e
} finally {
  await b.close()
}
