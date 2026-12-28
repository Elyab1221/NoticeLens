import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { launch, base, selectLanguage } from './launch.mjs'

const browser = await launch()
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 320, height: 640 } : { width: 1366, height: 850 },
      hasTouch: mobile,
      isMobile: mobile,
      serviceWorkers: 'block',
    })
    const media = []
    page.on('request', (r) => {
      if (/\.(mp4|vtt)$/.test(new URL(r.url()).pathname)) media.push(r.url())
    })
    await page.goto(base)
    await page.waitForLoadState('networkidle')
    if (mobile) await selectLanguage(page, 'am')
    const trigger = page.locator('.watch-demo')
    await trigger.waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: 'test-results/video-entry-' + mobile + '.png' })
    assert.deepEqual(media, [])
    if (mobile) await trigger.tap()
    else await trigger.click()
    const player = page.locator('video')
    const buttons = page.locator('.demo-captions button')
    const off = buttons.first()
    const english = buttons.filter({ hasText: 'English' })
    const amharic = buttons.filter({ hasText: 'አማርኛ' })
    const checkCaptions = async (code) => {
      await page.waitForFunction((lang) => {
        const tracks = Array.from(document.querySelector('video').textTracks)
        const active = tracks.filter((track) => track.mode === 'showing')
        if (!lang) return tracks.every((track) => track.mode === 'disabled')
        return (
          active.length === 1 &&
          active[0].language === lang &&
          active[0].cues?.length === 15 &&
          active[0].cues[14].endTime === 103.85 &&
          active[0].activeCues?.length > 0
        )
      }, code)
      const selected = { en: english, am: amharic, '': off }[code]
      await selected.and(page.locator('[aria-pressed=true]')).waitFor()
      assert.equal(await page.locator('.demo-captions [aria-pressed=true]').count(), 1)
    }
    await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0.35)
    assert.deepEqual(
      await player.evaluate((v) => [v.duration, v.videoWidth, v.videoHeight]),
      [105, 1920, 992],
    )
    assert(
      await player.evaluate((v) => !v.muted && v.volume > 0 && v.webkitAudioDecodedByteCount > 0),
      'The demo should play with an audible soundtrack after the user opens it',
    )
    assert.match(await trigger.textContent(), /1:45/)
    for (const lang of ['en', 'am']) {
      const data = await player.locator(`track[srclang="${lang}"]`).getAttribute('src')
      assert.equal(
        data,
        'data:text/vtt;base64,' + readFileSync(`public/demo-${lang}.vtt`, 'base64'),
      )
    }
    await checkCaptions(mobile ? 'am' : '')
    if (mobile) await off.tap()
    else await english.press('Enter')
    await checkCaptions(mobile ? '' : 'en')
    if (mobile) await amharic.tap()
    else await off.press('Space')
    await checkCaptions(mobile ? 'am' : '')
    assert(await player.evaluate((v) => !v.paused && v.currentTime > 0.35))
    if (!mobile) await english.click()
    await player.evaluate((v) => {
      v.pause()
      v.currentTime = 11
    })
    await page.waitForFunction(() => !document.querySelector('video').seeking)
    await checkCaptions(mobile ? 'am' : 'en')
    const text = await player.evaluate(
      (v) => Array.from(v.textTracks).find((t) => t.mode === 'showing').activeCues[0].text,
    )
    assert.match(text, mobile ? /በእንግሊዝኛና በአማርኛ/ : /NoticeLens works in English and Amharic/)
    assert(await page.locator('[role=dialog]').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
    await page.screenshot({ path: 'test-results/video-open-' + mobile + '.png' })
    // Simulate the track change produced by the native fullscreen controls.
    await player.evaluate((v) => {
      for (const track of v.textTracks) track.mode = 'disabled'
    })
    await checkCaptions('')
    await player.evaluate((v) => {
      v.textTracks[0].mode = 'showing'
      v.currentTime = 102
    })
    await page.waitForFunction(() => !document.querySelector('video').seeking)
    await checkCaptions('en')
    assert.match(
      await player.evaluate((v) => v.textTracks[0].activeCues[0].text),
      /noticelens-psi\.vercel\.app/,
    )
    await amharic.click()
    await checkCaptions('am')
    await off.click()
    await checkCaptions('')
    assert(!media.some((url) => new URL(url).pathname.endsWith('.vtt')))
    assert(await player.evaluate((v) => v.paused && Math.abs(v.currentTime - 102) < 0.1))
    if (mobile) await page.locator('.dialog .close').tap()
    else await page.keyboard.press('Escape')
    await player.waitFor({ state: 'detached' })
    if (!mobile) assert(await trigger.evaluate((t) => t === document.activeElement))
    if (!mobile) {
      await page.route('**/demo-en.vtt*', (r) => r.abort())
      await trigger.click()
      await player.locator('track[srclang=en]').evaluate((track) => {
        track.src = '/demo-en.vtt?simulate=offline'
      })
      await english.click()
      await page.getByText(/Could not load the selected captions/).waitFor()
      await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0.35)
      await checkCaptions('')
      await amharic.click()
      await checkCaptions('am')
      await page.keyboard.press('Escape')
      await player.waitFor({ state: 'detached' })
    }
    await page.route('**/noticelens-demo.mp4*', (r) => r.abort())
    await trigger.click()
    const fallback = page.locator('.dialog [role=alert] a')
    await fallback.click()
    await page.waitForURL('**/#home/demo')
    await page.close()
    console.log(
      mobile
        ? 'Amharic mobile playback and subtitles passed'
        : 'Desktop playback and keyboard close passed',
    )
  }
} finally {
  await browser.close()
}
