import { launch, base, selectLanguage } from './launch.mjs'
import assert from 'node:assert/strict'

const engine = process.argv[2] || 'chromium'
const browser = await launch(engine)
const ctx = await browser.newContext({
  viewport: { width: 320, height: 740 },
  colorScheme: 'dark',
  hasTouch: true,
  reducedMotion: 'reduce',
  isMobile: engine !== 'firefox',
})
const p = await ctx.newPage()
p.setDefaultTimeout(18000)
p.setDefaultNavigationTimeout(60000)
const button = (name, root = p) => root.getByRole('button', { name, exact: true }).first()
const section = (label) => p.locator('.category-select select').selectOption({ label })
const errors = []
p.on('pageerror', (error) => errors.push(error.name))
const checkFit = async (selector) => {
  const sizes = await p.evaluate(
    (selector) =>
      [document.documentElement, ...document.querySelectorAll(selector)].map(
        (el) => el.scrollWidth - el.clientWidth,
      ),
    selector,
  )
  assert.ok(
    sizes.every((d) => d <= 1),
    JSON.stringify(sizes),
  )
}
const snap = async (name) => p.screenshot({ path: 'test-results/fields-' + name + '.png' })
try {
  await p.goto(base + '/#new')
  await button('Paste notice text').click()
  await p
    .getByRole('textbox', { name: 'Notice text', exact: true })
    .fill(
      [
        'Engineering Admission',
        'Applicants must be under 23 years old.',
        'Minimum GPA of 3.25/4.0.',
        'Minimum cumulative average of 85% in Mathematics, Physics and Chemistry.',
        'Application deadline: March 15, 2027 (Megabit 7, 2019 E.C.).',
      ].join('\n'),
    )
  await button('Analyze text').click()
  await p.waitForSelector('.reader')
  await section('Eligibility')
  const age = p.locator('.criterion').filter({ hasText: 'under 23' })
  await age.locator('select').selectOption('yes')
  assert.match(await age.innerText(), /Meets requirement/)
  const grade = p.getByLabel('Your GPA on the same scale')
  const block = p.locator('.criterion').filter({ hasText: '3.25/4.0' })
  const state = async (value) =>
    assert.equal(await block.locator('.comparison b').innerText(), value)
  await state('Cannot determine')
  await grade.fill('3.249')
  await state('Does not meet requirement')
  await grade.fill('3.25')
  await state('Meets requirement')
  await grade.fill('4.01')
  await state('Cannot determine')
  assert(await button('Save notice and answers').isDisabled())
  await grade.fill('3.6')
  const percent = p.getByLabel('Your average for the listed subjects (%)')
  await percent.fill('84.99')
  const row = p.locator('.criterion').filter({ has: percent })
  assert.match(await row.innerText(), /Does not meet requirement/)
  await percent.fill('85')
  assert.match(await row.innerText(), /Meets requirement/)
  await checkFit('.criterion,.gpa-fields')
  await button('Save notice and answers').click()
  await p.getByText('Answers saved', { exact: true }).waitFor()
  await selectLanguage(p, 'am')
  await block.locator('.comparison b').waitFor()
  assert.match(await block.innerText(), /መስፈርቱን ያሟላል/)
  await checkFit('.criterion,.gpa-fields')
  await block.scrollIntoViewIfNeeded()
  await snap('gpa-am')
  await selectLanguage(p, 'en')
  await section('Dates')
  await button('Confirm deadline').click()
  const dialog = p.getByRole('dialog')
  await dialog.locator('.date-options').waitFor()
  await checkFit('.dialog,.date-options,.date-options .btn')
  assert.deepEqual(
    await dialog.locator('time').evaluateAll((els) => els.map((el) => el.getClientRects().length)),
    [1, 1],
  )
  await snap('dates-dark')
  await button('Cancel', dialog).click()
  await selectLanguage(p, 'am')
  await p.locator('.calendar-review .btn').first().click()
  await dialog.locator('.date-options').waitFor()
  await checkFit('.dialog,.date-options,.date-options .btn')
  await snap('dates-am')
  assert.deepEqual(errors, [])
  console.log(
    '320px mobile: age, GPA below/equal/above scale, 85%, save, dark mode and Amharic controls passed',
  )
} catch (error) {
  await snap('error').catch(() => {})
  throw error
} finally {
  await browser.close()
}
