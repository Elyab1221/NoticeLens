import { launch, base } from './launch.mjs'
import assert from 'node:assert/strict'
const b = await launch()
try {
  const p = await b.newPage({
    colorScheme: 'dark',
    reducedMotion: 'reduce',
    viewport: { width: 1366, height: 850 },
  })
  await p.goto(base)
  const toggle = p.locator('.theme-toggle')
  await p.getByTitle('Switch to light mode').waitFor()
  const dark = () =>
    p.evaluate(() => getComputedStyle(document.documentElement).colorScheme === 'dark')
  assert(await dark())
  await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  for (const [route, sel] of [
    ['home', '.mast'],
    ['overview', '.overview-grid'],
    ['new', '.drop'],
    ['notice/example', '.reader'],
    ['settings', '.settings'],
  ]) {
    await p.evaluate((r) => (location.hash = r), route)
    await p.waitForSelector(sel)
    await p.evaluate(() => document.fonts.ready)
    await p.screenshot({ path: 'test-results/dark-' + route.replace('/', '-') + '.png' })
    const issues = await p.evaluate(async () =>
      (await axe.run(document, { runOnly: ['color-contrast'] })).violations.flatMap((v) =>
        v.nodes.map((n) => n.target),
      ),
    )
    console.log(route, issues)
    assert.deepEqual(issues, [])
    for (const width of [320, 360, 420, 768, 990, 1366]) {
      await p.setViewportSize({ width, height: 850 })
      assert(
        await p
          .locator('.mast > div,.app-bar')
          .first()
          .evaluate((h) => h.scrollWidth <= h.clientWidth + 1),
        route + ' ' + width,
      )
    }
  }
  await toggle.click()
  assert(!(await dark()))
  await p.reload()
  await p.getByTitle('Switch to dark mode').waitFor()
  assert(!(await dark()))
  await toggle.click()
  await p.goto(base + '/#home')
  await p.reload()
  await p.getByTitle('Switch to light mode').waitFor()
  assert(await dark())
} finally {
  await b.close()
}
