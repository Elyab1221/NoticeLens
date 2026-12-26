import { base, launch, shot } from './launch.mjs'
import assert from 'node:assert/strict'

const browser = await launch()
const context = await browser.newContext({
  viewport: { width: 1366, height: 850 },
  reducedMotion: 'reduce',
})
const page = await context.newPage()
let current = page
const failures = []
const requests = []
function watchRequests(r) {
  if (r.url().includes('/api/gemini')) requests.push(r.method())
}
context.on('request', watchRequests)
page.on('pageerror', (err) => failures.push(err.message))
page.setDefaultTimeout(22000)
const role = (role, name) => page.getByRole(role, { name, exact: true })
const tab = (name) => role('tab', name)
const selected = page.locator('.demo-row[aria-pressed=true]')
const mark = page.locator('.sample-paper mark')
const source = page.locator('.demo-citation blockquote')
const checks = page.locator('.demo-task input')
const focus = async (id) => page.waitForFunction((id) => document.activeElement?.id === id, id)
const word = async (locator) => (await locator.innerText()).trim()
const noOverflow = async (p) =>
  assert(
    await p.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth + 1 &&
        [
          ...document.querySelectorAll('.landing section, .demo-tabs, .demo-row, .mast > div'),
        ].every((el) => el.scrollWidth <= el.clientWidth + 1),
    ),
  )
try {
  await page.goto(base)
  await page.waitForLoadState('networkidle')
  await page.locator('.maker-story img').evaluate((img) => img.decode())
  await shot(page, 'landing-desktop')
  await role('link', 'See how it works').click()
  await focus('demo')
  await page.keyboard.press('Tab')
  await focus('demo-tab-overview')
  assert.equal(await page.locator('.demo-row').count(), 4)
  for (const row of await page.locator('.demo-row').all()) {
    await row.click()
    assert.equal(await row.getAttribute('aria-pressed'), 'true')
    assert.equal(await word(mark), await word(source))
  }
  await page.locator('.sample-sentence').filter({ hasText: 'GPA' }).click()
  assert.match(await word(selected), /Eligibility/)
  await tab('Highlights').press('End')
  await focus('demo-tab-translate')
  await page.locator('.passage-pair').waitFor()
  for (let i = 0; i < 4; i++) {
    const english = await word(page.locator('.passage-pair [lang=en] p'))
    const amharic = await word(page.locator('.passage-pair [lang=am] p'))
    assert.equal(english, await word(mark))
    assert.match(amharic, /\p{Script=Ethiopic}/u)
    assert.deepEqual(amharic.match(/\d+(?:\.\d+)?/g), english.match(/\d+(?:\.\d+)?/g))
    await role('button', 'Next passage').click()
  }
  await role('button', 'Previous passage').click()
  assert.match(await word(mark), /15 March 2027/)
  await page.locator('.demo').screenshot({ path: 'test-results/demo-translation.png' })
  await tab('Translation').press('ArrowLeft')
  await focus('demo-tab-tasks')
  await checks.last().check()
  assert.match(await word(page.locator('.task-count')), /^0 of 2/)
  await checks.first().check()
  await checks.nth(1).check()
  assert.match(await word(page.locator('.task-count')), /^2 of 2/)
  await checks.last().uncheck()
  await page.locator('.demo').screenshot({ path: 'test-results/demo-checklist.png' })
  await role('link', 'Open in reader').click()
  await page.locator('.reader .task').first().waitFor()
  assert.equal(await page.locator('.reader .task.done').count(), 2)
  await page.locator('.reader .task input').first().uncheck()
  await role('link', 'Back to Overview').click()
  await page.locator('.overview-grid').waitFor()
  assert.ok(page.url().endsWith('#overview'))
  await page.locator('.brand:visible').first().click()
  await role('link', 'Try the demo').click()
  await focus('demo')
  await tab('Checklist').click()
  assert.equal(await page.locator('.demo-task input:checked').count(), 1)
  await role('link', 'Try the demo').click()
  await focus('demo')
  await role('link', 'Why I built it').click()
  await focus('story')
  assert.match(await word(page.locator('#story')), /AIGEN Hackathon 2026/)
  await page.locator('.story-link').click()
  await page.locator('.reader .fact.date').first().click()
  assert.match(await word(page.locator('.source-text mark')), /15 March 2027/)
  await role('link', 'Back to Overview').click()
  await page.locator('.overview-grid').waitFor()
  assert.ok(page.url().endsWith('#overview'))
  await page.locator('.brand:visible').first().click()
  await role('link', 'FAQ').click()
  await focus('questions')
  for (const summary of await page.locator('.landing-questions summary').all()) {
    await summary.press('Enter')
    assert(await summary.locator('+ p').isVisible())
    await summary.press('Space')
    assert(!(await summary.locator('+ p').isVisible()))
  }
  await role('link', 'Back to top').click()
  await page.waitForFunction(() => scrollY === 0)
  await role('link', 'Open workspace').click()
  await page.locator('.overview-grid').waitFor()
  assert.equal(await page.locator('.list-item').count(), 0)
  await page.locator('.brand:visible').first().click()
  await role('link', 'Analyze a document').click()
  await page.locator('.drop').waitFor()
  console.log('Desktop demo, keyboard, source matching, translation, checklist and story passed')

  const mobile = await browser.newPage({
    viewport: { width: 320, height: 640 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  current = mobile
  mobile.on('request', watchRequests)
  mobile.on('pageerror', (err) => failures.push(err.message))
  const checkAccessibility = async (state) => {
    const issues = await mobile.evaluate(async () => {
      const audit = await axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
      })
      return audit.violations.map(({ id, nodes }) => [id, nodes.map((n) => n.target)])
    })
    if (issues.length) failures.push({ state, issues })
  }
  await mobile.goto(base + '/#home/demo')
  await mobile.waitForSelector('.demo')
  await mobile.waitForFunction(() => document.activeElement.id === 'demo')
  await mobile.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  const menu = mobile.locator('.mast-toggle')
  await menu.tap()
  await checkAccessibility('menu')
  await mobile.keyboard.press('Escape')
  assert.equal(await menu.getAttribute('aria-expanded'), 'false')
  await menu.tap()
  await mobile.locator('#mobile-sections a[href="#home/story"]').tap()
  await mobile.waitForFunction(() => document.activeElement.id === 'story')
  assert.equal(await menu.getAttribute('aria-expanded'), 'false')
  await mobile.locator('.source-toggle').tap()
  await checkAccessibility('expanded paper')
  await mobile.locator('.sample-sentence').filter({ hasText: 'recommendation' }).tap()
  await mobile.locator('.demo-row:focus').waitFor()
  assert.match(await word(mobile.locator('.demo-row:focus')), /Required documents/)
  await mobile.locator('.source-toggle').tap()
  await mobile.locator('.demo-row').first().tap()
  await checkAccessibility('selected passage')
  assert.equal(await mobile.locator('.demo-row[aria-pressed=true] + .demo-citation').count(), 1)
  await mobile.locator('.demo-citation').waitFor()
  await mobile.locator('.maker-story img').evaluate((img) => img.decode())
  await shot(mobile, 'landing-english-phone')
  await mobile.locator('#demo-tab-tasks').tap()
  await mobile.locator('.demo-task').first().tap()
  await checkAccessibility('checklist')
  await mobile.locator('#demo-tab-translate').tap()
  await mobile.locator('.passage-picker button').last().tap()
  await checkAccessibility('translation')
  await mobile.locator('summary').first().tap()
  await checkAccessibility('answers')
  await mobile.locator('summary').first().tap()
  await mobile.locator('#demo-tab-overview').tap()
  await mobile.locator('.mast select').selectOption('am')
  await mobile.locator('html[lang=am]').waitFor()
  await mobile.locator('.maker-story img').evaluate((img) => img.decode())
  await shot(mobile, 'landing-amharic-phone')
  await checkAccessibility('Amharic')
  for (const w of [320, 375, 768, 920, 1024, 1366]) {
    await mobile.setViewportSize({ width: w, height: 800 })
    for (const t of await mobile.locator('.demo-tabs button').all()) {
      await t.click()
      await noOverflow(mobile)
    }
  }
  await mobile.locator('.mast select').selectOption('en')
  assert.deepEqual(requests, [])
  assert.deepEqual(failures, [])
  console.log(
    'Mobile menu, direct demo link, Amharic across six sizes and no Gemini traffic passed',
  )
} catch (error) {
  await shot(current, 'landing-failure').catch(() => {})
  throw error
} finally {
  await browser.close()
}
