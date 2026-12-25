import assert from 'node:assert/strict'
import { launch, base } from './launch.mjs'

const browser = await launch()
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 360, height: 740 } : { width: 1366, height: 850 },
      hasTouch: mobile,
      isMobile: mobile,
      serviceWorkers: 'block',
    })
    const media = []
    page.on('request', (r) => {
      if (/\.(mp4|vtt)$/.test(r.url())) media.push(r.url())
    })
    await page.goto(base)
    await page.waitForLoadState('networkidle')
    if (mobile) await page.locator('.mast select').selectOption('am')
    const trigger = page.locator('.watch-demo')
    await trigger.waitFor()
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: 'test-results/video-entry-' + mobile + '.png' })
    assert.deepEqual(media, [])
    if (mobile) await trigger.tap()
    else await trigger.click()
    const player = page.locator('video')
    await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0.15)
    assert.equal(await player.evaluate((v) => v.duration), 90)
    assert(
      await player.evaluate((v) => !v.muted && v.volume > 0 && v.webkitAudioDecodedByteCount > 0),
      'The demo should play with an audible soundtrack after the user opens it',
    )
    assert.match(await trigger.textContent(), /1:30/)
    if (!mobile)
      await player.evaluate((v) => {
        v.textTracks[0].mode = 'hidden'
      })
    await page.waitForFunction(
      (lang) =>
        Array.from(document.querySelector('video').textTracks).some(
          (track) =>
            track.language === lang && track.cues?.length === 14 && track.cues[13].endTime === 89.8,
        ),
      mobile ? 'am' : 'en',
    )
    if (mobile)
      await page.waitForFunction(() =>
        Array.from(document.querySelector('video').textTracks).some(
          (track) => track.language === 'am' && track.activeCues?.length > 0,
        ),
      )
    await player.evaluate((v) => {
      v.pause()
      v.currentTime = 11
    })
    await page.waitForFunction(() => !document.querySelector('video').seeking)
    assert(await page.locator('[role=dialog]').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
    await page.screenshot({ path: 'test-results/video-open-' + mobile + '.png' })
    if (mobile) await page.locator('.dialog .close').tap()
    else await page.keyboard.press('Escape')
    await player.waitFor({ state: 'detached' })
    if (!mobile) assert(await trigger.evaluate((t) => t === document.activeElement))
    await page.route('**/noticelens-demo.mp4', (r) => r.abort())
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
