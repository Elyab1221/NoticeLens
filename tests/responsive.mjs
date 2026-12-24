import { base, launch, shot } from './launch.mjs'
import assert from 'node:assert/strict'
const b = await launch()
const issues = []
try {
  const p = await b.newPage({ reducedMotion: 'reduce' })
  p.on('pageerror', (e) => issues.push(e.message.slice(0, 150)))
  await p.goto(base)
  await p.waitForLoadState('networkidle')
  await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
  const routes = ['home', 'overview', 'notices', 'new', 'offline', 'settings', 'notice/example']
  for (const [width, height] of [
    [1280, 800],
    [375, 812],
    [320, 600],
    [768, 1024],
    [844, 390],
    [1024, 768],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width, height })
    for (const route of routes) {
      await p.evaluate((h) => (location.hash = h), route)
      const selector =
        route === 'home'
          ? '.demo'
          : route === 'notice/example'
            ? '.reader'
            : route === 'settings'
              ? '.settings'
              : route === 'overview'
                ? '.overview-grid'
                : route === 'new'
                  ? '.drop'
                  : '.empty'
      await p.waitForSelector(selector)
      await p.evaluate(() => document.fonts.ready)
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)
      if (overflow) issues.push([route, width, 'overflow'])
      if ([375, 1280, 1440].includes(width)) await shot(p, route.split('/')[0] + '-' + width)
      if ([375, 1280].includes(width)) {
        const a = await p.evaluate(async () => {
          const test = await axe.run(document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
          })
          return test.violations.map((v) => [v.id, v.nodes.slice(0, 2).map((n) => n.target)])
        })
        if (a.length) issues.push([route, width, JSON.stringify(a)])
      }
    }
    await p.locator('.app-bar select').selectOption('am')
    await p.locator('html[lang=am]').waitFor()
    for (const route of ['notice/example', 'settings', 'overview', 'home']) {
      await p.evaluate((h) => (location.hash = h), route)
      await p.waitForSelector(
        route === 'home'
          ? '.demo'
          : route === 'notice/example'
            ? '.reader'
            : route === 'settings'
              ? '.settings'
              : '.overview-grid',
      )
      if ([375, 1280].includes(width)) await shot(p, 'am-' + route.split('/')[0] + '-' + width)
      if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1))
        issues.push([route, 'am', width, 'overflow'])
    }
    await p.locator('.mast select').selectOption('en')
    console.log('reviewed', width, height)
  }
  console.log('issues', JSON.stringify(issues))
  assert.deepEqual(issues, [])
} finally {
  await b.close()
}
