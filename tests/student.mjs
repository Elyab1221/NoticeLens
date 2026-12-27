import { launch, base, choose, shot, selectLanguage } from './launch.mjs'
import assert from 'node:assert/strict'

const browser = await launch()
const c = await browser.newContext({
  viewport: { width: 1366, height: 880 },
  reducedMotion: 'reduce',
})
const p = await c.newPage()
p.setDefaultTimeout(15000)
const btn = (name) => p.getByRole('button', { name, exact: true }).first()
const change = async (lang) => {
  await selectLanguage(p, lang)
  await p.locator('html[lang=' + lang + ']').waitFor()
}
const open = async (route) => {
  await p.locator('nav a[href="#' + route + '"]').click()
  await p.locator('nav a[aria-current=page][href="#' + route + '"]').waitFor()
}
const tab = async (value) => p.locator('.category-select select').selectOption(value)
const issues = []
p.on('pageerror', (e) => issues.push(e.message.slice(0, 100)))
const review = async (label, axe = false) => {
  await p.evaluate(() => document.fonts.ready)
  const extra = await p.evaluate(async (check) => {
    const nodes = [
      document.body,
      ...document.querySelectorAll(
        '.criterion,.reading-guide,.task,.opportunity-row,.page-title,.reader-heading,.analysis-scroll,.research,.timeline-panel,.section-guide,.categories button,.stage-select,.dialog',
      ),
    ]
    const result = nodes
      .filter((n) => n.clientWidth > 0 && n.scrollWidth > n.clientWidth + 2)
      .map((n) => n.className || 'body')
    if (check) {
      const test = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
      })
      for (const v of test.violations) result.push([v.id, v.nodes.slice(0, 3).map((n) => n.target)])
    }
    return result
  }, axe)
  if (extra.length) issues.push([label, extra])
}
try {
  await p.goto(base + '/#new')
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  const bootstrap = await p.request.get(base + '/api/account')
  assert.ok(bootstrap.ok())
  assert.match(bootstrap.headers()['cache-control'], /no-store/)
  const configured = (await bootstrap.json()) !== null
  await open('settings')
  const google = btn('Continue with Google')
  if (configured) {
    await p
      .locator('.account-panel button:enabled')
      .filter({ hasText: 'Continue with Google' })
      .waitFor()
    assert.ok(await google.isEnabled())
  } else {
    await p.getByText(/Google sign-in is not configured/).waitFor()
    assert.ok(await google.isDisabled())
  }
  await p.getByRole('link', { name: 'Continue without an account' }).click()
  await p.waitForURL('**/#overview')
  await open('new')
  console.log('Guest mode passed, sign-in configured:', configured)
  await choose(p, 'am-admission.pdf')
  await p.locator('.reader canvas:visible').waitFor()
  await p.locator('.reading-guide').waitFor()
  await review('English reading guide', true)
  await shot(p, 'student-reading')
  await p.locator('.reading-guide button').filter({ hasText: '2028-02-23' }).click()
  assert.match(await p.locator('.source-text mark').innerText(), /ቀነ ገደቡ/)
  assert.match(await p.locator('.page-control').innerText(), /2 \/ 2/)
  await btn('Eligibility').click()
  await p.getByLabel('Does this describe you?').selectOption('yes')
  await p.getByLabel('Your current grade').fill('12')
  await p.getByLabel('Your GPA on the same scale').fill('3.6')
  await p.getByLabel('Verified scale maximum').fill('4')
  await p.waitForFunction(() => document.querySelectorAll('.comparison.meets').length === 3)
  await review('Amharic conditions', true)
  await btn('Save notice and answers').click()
  await p.locator('.doc-meta .saved').waitFor()
  await btn('Translation').click()
  await p.getByLabel('Section to translate').selectOption('eligibility')
  await btn('Review offline translation').click()
  const draft = await p.getByLabel('English translation').inputValue()
  assert.match(draft, /3.5/)
  assert.match(draft, /Grade 12/)
  await btn('Save translation').click()
  await p.locator('.translated[lang=en]').waitFor()
  await shot(p, 'student-translation')
  await btn('Checklist').click()
  await p.locator('.task input').first().check()
  await p.locator('.task.done').first().waitFor()
  await review('Checklist', true)
  await btn('Research').click()
  await btn('Add source').click()
  await review('Research', true)
  await btn('Cancel').click()
  await btn('Check a provider page').click()
  await p.getByRole('combobox', { name: 'Provider page' }).waitFor()
  await review('Provider directory', true)
  await btn('Cancel').click()
  await change('am')
  await p.setViewportSize({ width: 768, height: 1024 })
  await tab('overview')
  await p.locator('.reading-guide').waitFor()
  await shot(p, 'student-tablet')
  await review('Tablet Amharic', true)
  await tab('eligibility')
  await p.waitForFunction(() => document.querySelectorAll('.comparison.meets').length === 3)
  await p.setViewportSize({ width: 320, height: 660 })
  await review('Small phone', true)
  await shot(p, 'student-small')
  await p.setViewportSize({ width: 390, height: 844 })
  await c.setOffline(true)
  await p.reload()
  await p.locator('.reading-guide').waitFor()
  await p.locator('html[lang=am]').waitFor()
  await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  await tab('translate')
  await p.locator('.analysis-scroll .field select').first().selectOption('eligibility')
  await p.locator('.translated[lang=en]').waitFor()
  await review('Offline translation', true)
  await shot(p, 'student-offline-translation')
  await tab('tasks')
  await p.locator('.task.done').waitFor()
  await tab('evidence')
  await p.locator('.fact').first().click()
  await p.locator('.source-box').waitFor()
  await p.locator('.source-box button').last().click()
  await p.locator('.source-text mark:visible').waitFor()
  await review('Mobile source', true)
  await open('opportunities')
  await p.locator('.opportunity-row').waitFor()
  await review('Phone opportunities', true)
  await shot(p, 'student-index-am')
  await open('planner')
  await p.locator('.timeline').waitFor()
  await review('Offline planner', true)
  console.log(
    'Two-page Amharic PDF, grade, citizenship, GPA, English comparison, evidence and offline checklist passed',
  )
  await c.setOffline(false)
  await change('en')
  await open('new')
  await choose(p, 'undated.pdf')
  await tab('eligibility')
  await p.getByText('No eligibility conditions found').waitFor()
  await tab('dates')
  assert.equal(await p.locator('.timeline .date').count(), 0)
  await btn('Save offline').click()
  await p.locator('.doc-meta .saved').waitFor()
  await open('new')
  await choose(p, 'wide.pdf')
  await btn('Save offline').click()
  await p.locator('.doc-meta .saved').waitFor()
  assert.ok((await p.locator('.reader h1').innerText()).length > 80)
  await review('Long title')
  await open('opportunities')
  await p.waitForFunction(() => document.querySelectorAll('.opportunity-row').length === 3)
  await p.getByLabel('Search opportunities').fill('InternationalUndergraduate')
  await p.waitForFunction(() => document.querySelectorAll('.opportunity-row').length === 1)
  await p.getByLabel('Filter by status').selectOption('submitted')
  await p.getByText('No matching opportunities').waitFor()
  await btn('Clear filters').click()
  await p.waitForFunction(() => document.querySelectorAll('.opportunity-row').length === 3)
  await p.addStyleTag({ content: 'html{font-size:24px!important}' })
  for (const width of [320, 375, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 900 })
    for (const lang of ['en', 'am']) {
      await change(lang)
      await review('Large text ' + width + ' ' + lang)
    }
  }
  console.log('Missing dates and criteria, long title, search and stage filter passed')
  console.log('Layout and accessibility', JSON.stringify(issues))
  assert.deepEqual(issues, [])
} catch (e) {
  await shot(p, 'student-failure').catch(() => {})
  console.log(JSON.stringify(issues))
  throw e
} finally {
  await browser.close()
}
