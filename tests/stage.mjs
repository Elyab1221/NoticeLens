import { base, launch, shot, choose } from './launch.mjs'
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.on('pageerror', (e) => console.log('page error', e.message.slice(0, 190)))
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('error', m.text().slice(0, 190))
  })
  await page.goto(base)
  await page.waitForLoadState('networkidle')
  await shot(page, 'landing')
  await page.getByText('See how it works').click()
  await page.locator('.demo:focus').waitFor()
  await page.getByText('Open workspace').click()
  await page.getByText('Your workspace').waitFor()
  await shot(page, 'overview')
  for (const f of ['scholarship.pdf', 'amharic.pdf', 'school.png', 'scanned.pdf', 'amharic.jpg']) {
    await page.evaluate(() => {
      location.hash = 'new'
    })
    await choose(page, f)
    await page.waitForFunction(
      () => location.hash.startsWith('#notice/') || document.querySelector('.error,[role=dialog]'),
      null,
      { timeout: 125000 },
    )
    if (await page.locator('[role=dialog]').count())
      await page.getByText('Discard and continue').click()
    await page.locator('.reader').waitFor()
    console.log(
      f,
      await page.locator('main h1').first().innerText(),
      await page.locator('[role=alert]').allTextContents(),
    )
    await page.locator('main h1').first().waitFor()
  }
} finally {
  await browser.close()
}
