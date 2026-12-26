import { launch, base, selectLanguage } from './launch.mjs'
import assert from 'node:assert/strict'
// Run with either Playwright engine as an optional argument for cross-browser checks.
const engine = process.argv[2] || 'chromium'
const browser = await launch(engine)
const errors = []
const open = '[role=listbox].language-menu'
const waitFocus = async (p, code) =>
  p.waitForFunction((c) => document.activeElement?.getAttribute('lang') === c, code)
try {
  for (const [theme, width] of [
    ['light', 1280],
    ['dark', 1280],
    ['dark', 320],
    ['light', 375],
  ]) {
    const mobile = width < 600
    const p = await browser.newPage({
      viewport: { width, height: 835 },
      colorScheme: theme,
      reducedMotion: 'reduce',
      hasTouch: mobile,
      isMobile: mobile && engine !== 'firefox',
    })
    p.setDefaultTimeout(13000)
    p.on('pageerror', (e) => errors.push(e.name))
    await p.goto(base)
    await p.locator('.mast').waitFor()
    await p.waitForFunction(
      (name) => getComputedStyle(document.documentElement).colorScheme === name,
      theme,
    )
    await p.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
    const menu = p.locator(open)
    const trigger = p.locator('.mast .language')
    assert.match(await trigger.getAttribute('aria-label'), /Interface language.*English/)
    await p.evaluate(() => document.fonts.ready)
    if (mobile) await trigger.tap()
    else {
      await trigger.focus()
      await p.keyboard.press('Enter')
      await waitFocus(p, 'en')
    }
    await menu.waitFor()
    assert.equal(await trigger.getAttribute('aria-expanded'), 'true')
    const options = menu.getByRole('option')
    assert.deepEqual(await options.allTextContents(), ['English', 'አማርኛ'])
    assert.equal(await options.first().getAttribute('data-state'), 'checked')
    const rect = await menu.boundingBox()
    assert.ok(
      rect.x >= 0 && rect.x + rect.width <= width + 1 && rect.y >= 0 && rect.y + rect.height <= 835,
    )
    for (const el of await options.all()) assert.ok((await el.boundingBox()).height >= 44)
    await p.screenshot({
      path: 'test-results/lang-' + engine + '-' + theme + '-' + width + '.png',
      animations: 'disabled',
      clip: { x: width - Math.min(width, 640), y: 0, width: Math.min(width, 640), height: 245 },
    })
    const issues = await p.evaluate(
      async (sel) =>
        (
          await window.axe.run(document.querySelector(sel), {
            runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
          })
        ).violations.map((v) => v.id),
      open,
    )
    assert.deepEqual(issues, [])
    if (!mobile) {
      await options.last().hover()
      await waitFocus(p, 'am')
      assert.ok(await options.last().evaluate((el) => el.hasAttribute('data-highlighted')))
      await p.keyboard.press('Escape')
      await menu.waitFor({ state: 'hidden' })
      await p.waitForFunction(() => document.activeElement?.classList.contains('language'))
      assert.equal(await p.locator('html').getAttribute('lang'), 'en')
      await p.keyboard.press('Space')
      await waitFocus(p, 'en')
      await p.keyboard.press('ArrowDown')
      await waitFocus(p, 'am')
      await p.keyboard.press('Enter')
    } else await options.last().tap()
    await p.locator('html[lang=am]').waitFor()
    assert.match(await trigger.getAttribute('aria-label'), /ቋንቋ.*አማርኛ/)
    await p.evaluate(() => (location.hash = 'notice/example'))
    await p.locator('.doc-meta').waitFor()
    assert.match(await p.locator('.doc-meta').innerText(), /እንግሊዝኛ/)
    assert.match(await p.locator('.summary').first().textContent(), /ፋውንዴሽኑ/)
    assert.match(await p.locator('.summary + p').first().textContent(), /15 ማርች 2027/)
    const back = p.getByRole('link', { name: 'ወደ አጠቃላይ እይታ ይመለሱ' })
    assert.equal(await back.getAttribute('href'), '#overview')
    await back.click()
    await p.locator('.overview-grid').waitFor()
    await p.evaluate(() => (location.hash = 'settings'))
    await p.locator('.settings').waitFor()
    assert.match(await p.locator('.settings').innerText(), /0 ባይት/)
    await selectLanguage(p, 'en', p.locator('.settings .language'))
    assert.match(
      await p.locator('.app-bar .language').getAttribute('aria-label'),
      /Interface language.*English/,
    )
    await selectLanguage(p, 'am')
    await p.reload()
    await p.locator('html[lang=am] .settings').waitFor()
    await p.locator('.app-bar .language').click()
    await menu.waitFor()
    assert.equal(await options.last().getAttribute('data-state'), 'checked')
    await p.mouse.click(12, 480)
    await menu.waitFor({ state: 'hidden' })
    assert.equal(await p.locator('html').getAttribute('lang'), 'am')
    await p.close()
  }
  assert.deepEqual(errors, [])
  console.log(
    engine,
    'Open language menu, focus, contrast, Amharic navigation, Settings and persistence passed',
  )
} finally {
  await browser.close()
}
