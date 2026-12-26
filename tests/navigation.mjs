import assert from 'node:assert/strict'
import { base, launch } from './launch.mjs'
const b = await launch()
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 820 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(10000)
  p.setDefaultNavigationTimeout(60000)
  const verify = async (name) => {
    const active = p.locator('nav [aria-current="page"]')
    await p.locator('nav [aria-current="page"][href="#' + name + '"]').waitFor()
    assert.equal(await active.count(), 1)
    if (name === 'new') await p.locator('.drop').waitFor()
    if (name === 'planner') await p.locator('.planner').waitFor()
  }
  for (const route of [
    'new',
    'planner',
    'overview',
    'new',
    'notices',
    'opportunities',
    'settings',
    'offline',
    'notice/example',
    'saved',
  ]) {
    const name = route === 'saved' ? 'offline' : route.startsWith('notice/') ? 'notices' : route
    await p.goto(base + '/#' + route)
    await verify(name)
    await p.reload()
    await verify(name)
    if (route === 'notice/example') await p.locator('.reader').waitFor()
  }
  await p.locator('nav a[href="#planner"]').click()
  await verify('planner')
  await p.locator('nav a[href="#new"]').click()
  await verify('new')
  await p.goBack()
  await verify('planner')
  await p.goForward()
  await verify('new')
  await p.evaluate(() => history.replaceState(null, '', '#planner'))
  await verify('planner')
  await p.evaluate(() => history.pushState(null, '', '#new'))
  await verify('new')
  assert.deepEqual(errors, [])
  console.log(
    'Direct hashes, aliases, refresh, sidebar, browser history and programmatic navigation passed',
  )
} finally {
  await b.close()
}
