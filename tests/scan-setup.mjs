import { base, launch } from './launch.mjs'
import assert from 'node:assert/strict'

// Hold the real OCR language request. The synthetic clock advances the app's
// timers only. Tesseract still has to read the fixture in its own browser worker.
const browser = await launch()
async function scenario(target, outcome) {
  const context = await browser.newContext({ serviceWorkers: 'block' })
  const page = await context.newPage()
  const language = Promise.withResolvers()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.name))
  let requested = false
  await context.route('**/engine/eng.traineddata*', async (route) => {
    requested = true
    await language.promise
    await route.continue().catch(() => {})
  })
  const planner = target === 'planner'
  const button = (name) => page.getByRole('button', { name, exact: true })
  try {
    await page.clock.install()
    await page.goto(base + '/#' + target)
    const input = page.locator(planner ? '.plan-form input[type=file]' : 'input[type=file]')
    await input.setInputFiles('test-results/edge-past.png')
    if (!planner) {
      await page.locator('.scan-language select').selectOption('eng')
      await button('Read document').click()
    }
    await page
      .getByText(planner ? /Preparing the scan reader/ : /Loading recognition languages/)
      .waitFor()
    for (let n = 0; !requested && n < 200; n++) await page.waitForTimeout(50)
    assert(requested)
    await page.clock.fastForward(305000)
    const cancel = button(planner ? 'Stop' : 'Cancel')
    assert(await cancel.isVisible())
    assert.equal(await page.getByText(/Reading took too long/).count(), 0)
    if (outcome === 'timeout') {
      await page.clock.fastForward(301000)
      await page.getByText(/The scan reader could not start/).waitFor()
      assert(await button('Read document').isEnabled())
    } else if (outcome === 'stop') {
      await cancel.click()
      await button('Photo or screenshot').waitFor()
    }
    language.resolve()
    if (outcome === 'complete') {
      if (planner) {
        await page.waitForFunction(() =>
          document.querySelector('.plan-form textarea')?.value.includes('2026'),
        )
        assert.equal(await page.locator('.plan-row').count(), 0)
      } else await page.locator('.reader').waitFor()
    } else {
      await page.waitForTimeout(1200)
      assert.equal(await page.locator('.reader,.plan-row').count(), 0)
      if (planner) assert.equal(await page.locator('.plan-form textarea').inputValue(), '')
    }
    assert.deepEqual(errors, [])
    console.log('Slow recognition setup', target, outcome, 'passed')
  } finally {
    language.resolve()
    await context.close()
  }
}
try {
  await scenario('new', 'complete')
  await scenario('planner', 'complete')
  await scenario('planner', 'stop')
  await scenario('new', 'timeout')
} finally {
  await browser.close()
}
