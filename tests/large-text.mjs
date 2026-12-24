import { launch, base } from './launch.mjs'
import assert from 'node:assert/strict'
const b = await launch()
try {
  const p = await b.newPage({
    viewport: { width: 375, height: 812 },
    reducedMotion: 'reduce',
    hasTouch: true,
    isMobile: true,
  })
  const issues = []
  await p.goto(base)
  await p.waitForLoadState('networkidle')
  await p.addStyleTag({ content: 'html{font-size:24px!important}' })
  for (const width of [320, 375, 430, 768, 1280]) {
    await p.setViewportSize({ width, height: 850 })
    for (const route of [
      'home',
      'new',
      'overview',
      'notices',
      'offline',
      'settings',
      'notice/example',
    ]) {
      await p.evaluate((h) => (location.hash = h), route)
      await p.waitForFunction(
        (id) =>
          document.getElementById('main') &&
          (id === 'home'
            ? document.querySelector('.mast')
            : id.includes('/')
              ? document.querySelector('.reader')
              : document.querySelector('.sidebar a[aria-current=page]')?.getAttribute('href') ===
                '#' + id),
        route,
      )
      const overflow = await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            'header,nav,.demo-bar,button,h1,.app-bar,.categories,.viewer-bar,.reader-heading,.brand,.task,.field,body',
          ),
        ]
          .filter((el) => el.clientWidth > 0 && el.scrollWidth - el.clientWidth > 3)
          .map((el) => el.className || el.tagName),
      )
      if (overflow.length) issues.push([width, route, overflow])
    }
  }
  console.log('Large text overflow', JSON.stringify(issues))
  assert.deepEqual(issues, [])
} finally {
  await b.close()
}
