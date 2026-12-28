import { launch, base, shot, selectLanguage } from './launch.mjs'
import assert from 'node:assert/strict'
const b = await launch()
const p = await b.newPage({
  viewport: { width: 1280, height: 850 },
  colorScheme: 'light',
  serviceWorkers: 'block',
})
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.setDefaultTimeout(20000)
p.setDefaultNavigationTimeout(65000)
const go = (hash) => p.evaluate((h) => (location.hash = h), hash)
const ratio = async (el) =>
  el.evaluate((node) => {
    const light = (rgb) =>
      rgb
        .match(/\d+/g)
        .slice(0, 3)
        .map((c) => c / 255)
        .map((c) => (c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
        .reduce((v, c, i) => v + c * [0.2126, 0.7152, 0.0722][i], 0)
    const s = getComputedStyle(node)
    if (s.backgroundColor === 'rgba(0, 0, 0, 0)') return 0
    const a = light(s.color),
      b = light(s.backgroundColor)
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  })
const label = () => p.locator('.language:visible').first()
const waitLang = (lang) => p.waitForFunction((l) => document.documentElement.lang === l, lang)
try {
  await p.goto(base)
  await p.locator('.mast').waitFor()
  await p.evaluate(() => document.fonts.ready)
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') await p.locator('.theme-toggle').click()
    await p.waitForFunction(
      (name) => getComputedStyle(document.documentElement).colorScheme === name,
      theme,
    )
    await p.waitForTimeout(260)
    const primary = p.locator('.hero .solid').first()
    const contrast = await ratio(primary)
    assert.ok(contrast >= 7, theme + ' ' + contrast)
    await primary.hover()
    await p.waitForTimeout(250)
    assert.ok((await ratio(primary)) >= 4.5)
    await label().focus()
    await p.keyboard.press('Enter')
    const options = p.getByRole('listbox').getByRole('option')
    await options.first().waitFor()
    assert.equal(await options.count(), 2)
    for (const option of await options.all()) assert.ok((await ratio(option)) >= 4.5)
    await p.locator('.language-choice[lang=en]:focus').waitFor()
    await p.keyboard.press('End')
    await p.locator('.language-choice[lang=am]:focus').waitFor()
    await p.keyboard.press('Enter')
    await waitLang('am')
    for (const width of [1280, 360]) {
      await p.setViewportSize({ width, height: 820 })
      const tabs = p.locator('.demo-tabs button')
      const boxes = []
      for (const tab of await tabs.all()) {
        await tab.click()
        assert.equal(await tab.getAttribute('aria-selected'), 'true')
        const box = await tab.evaluate((n) => {
          const style = getComputedStyle(n, '::after'),
            parent = n.parentElement.getBoundingClientRect()
          return [
            style.borderBottomWidth,
            n.getBoundingClientRect().bottom - parent.bottom,
            parseFloat(style.width),
          ]
        })
        boxes.push(box)
      }
      assert.equal(boxes.length, 3)
      assert.ok(
        boxes.every(
          ([border, y, w]) =>
            border === '3px' && y === boxes[0][1] && Math.abs(w - boxes[0][2]) < 1.1,
        ),
        JSON.stringify(boxes),
      )
      assert.match(await p.locator('.passage-pair [lang=am]').innerText(), /15 ማርች 2027/)
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    }
    await p.setViewportSize({ width: 1280, height: 850 })
    await label().focus()
    await p.keyboard.press('Space')
    await options.first().waitFor()
    await p.locator('.language-choice[lang=am]:focus').waitFor()
    await p.keyboard.press('Home')
    await p.locator('.language-choice[lang=en]:focus').waitFor()
    await p.keyboard.press('Enter')
    await waitLang('en')
    let release
    const hold = new Promise((resolve) => {
      release = resolve
    })
    const pause = async (r) => {
      await hold
      await r.abort().catch(() => {})
    }
    await p.route('**/noticelens-demo.mp4*', pause)
    try {
      await p.locator('.watch-demo').click()
      const spinner = p.locator('.demo-buffer svg')
      await spinner.waitFor()
      // Request playback before the first bytes arrive, even on a slow network.
      await p.waitForFunction(() => document.querySelector('.demo-video')?.paused === false)
      assert.ok((await ratio(spinner)) > 7)
      await p.keyboard.press('Escape')
      await p.locator('.demo-buffer').waitFor({ state: 'hidden' })
    } finally {
      release()
      await p.unroute('**/noticelens-demo.mp4*', pause)
    }
    console.log(
      theme,
      'primary contrast',
      contrast.toFixed(1),
      'open listbox, keyboard, spinner and tabs passed',
    )
  }
  await go('notice/example')
  await p.locator('.reader').waitFor()
  await p.getByRole('link', { name: 'Back to Overview' }).click()
  await p.locator('.overview-grid').waitFor()
  await p.locator('nav a[href="#settings"]').click()
  await p.locator('.settings-footer').waitFor()
  assert.equal(
    await p
      .locator('nav a[href="#overview"]')
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    'rgba(0, 0, 0, 0)',
  )
  assert.equal(await p.locator('nav a[aria-current=page]').count(), 1)
  assert.equal(await p.locator('input[type=password]').count(), 0)
  for (const id of ['help', 'about', 'privacy']) {
    await p.locator('a[href="#settings/' + id + '"]').click()
    await p.locator('.settings-info h1').waitFor()
    if (id === 'privacy') assert.match(await p.locator('.settings-info').innerText(), /Gemini/)
    await p.getByRole('link', { name: 'Back to Settings' }).click()
  }
  await selectLanguage(p, 'am')
  await waitLang('am')
  assert.match(await p.locator('.side-foot').innerText(), /0 ባይት/)
  assert.match(await p.locator('.settings').innerText(), /መተግበሪያውን እንደገና ይክፈቱ/)
  await go('notice/example')
  await p.locator('.doc-meta').waitFor()
  assert.match(await p.locator('.doc-meta').innerText(), /እንግሊዝኛ/)
  await selectLanguage(p, 'en')
  await waitLang('en')
  assert.match(await p.locator('.doc-meta').innerText(), /English/)
  assert.deepEqual(errors, [])
  console.log(
    'Sample destination, instant selection, Settings resources, live language changes and badge passed',
  )
} catch (e) {
  await shot(p, 'polish-failure')
  throw e
} finally {
  await b.close()
}
