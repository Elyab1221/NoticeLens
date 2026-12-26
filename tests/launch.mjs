import { chromium, firefox, webkit } from 'playwright-core'
import { mkdirSync, existsSync } from 'node:fs'
export const base = process.env.BASE_URL || 'http://127.0.0.1:3210'
export const exe =
  process.env.CHROME_PATH ||
  [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
  ].find(existsSync)
export async function launch(engine = 'chromium') {
  mkdirSync('test-results', { recursive: true })
  if (engine === 'firefox') return firefox.launch({ headless: true })
  if (engine === 'webkit') return webkit.launch({ headless: true })
  if (engine !== 'chromium') throw Error('Expected chromium, firefox or webkit')
  return chromium.launch({ executablePath: exe, headless: true })
}
export async function shot(page, name) {
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({
    path: 'test-results/' + name + '.png',
    fullPage: true,
    animations: 'disabled',
  })
}
export async function choose(page, file) {
  await page.locator('input[type=file]').setInputFiles('test-results/' + file)
  await page.getByRole('button', { name: 'Read document' }).click({ timeout: 30000 })
}

export async function selectLanguage(
  page,
  language,
  trigger = page.locator('.language:visible').first(),
) {
  await trigger.click()
  await page
    .getByRole('listbox')
    .locator('[role=option][lang=' + language + ']')
    .click()
  await page.locator('html[lang=' + language + ']').waitFor()
  await page.getByRole('listbox').waitFor({ state: 'hidden' })
}
