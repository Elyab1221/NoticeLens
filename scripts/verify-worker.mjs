import { readFile, access } from 'node:fs/promises'
import { builtHomePath } from './sw.mjs'
const worker = await readFile('public/sw.js', 'utf8')
if (
  !worker.includes('notice-lens-shell-') ||
  !worker.includes('/_next/static/chunks/app/') ||
  !worker.includes('.css') ||
  !worker.includes("addEventListener('notificationclick'") ||
  !worker.includes("addEventListener('push'")
)
  throw Error('The offline worker was not built')
const urls = JSON.parse(worker.split('CORE=')[1].split(';')[0])
for (const url of urls) {
  if (url === '/') continue
  if (
    url.includes('/.well-known/') ||
    url.includes('/api/') ||
    url.includes('/__/auth/') ||
    /\/route-[\da-f]+\.js$/i.test(url)
  )
    throw Error('Server URL in offline shell')
  await access(url.startsWith('/_next/') ? url.replace('/_next/', '.next/') : 'public' + url)
}

const html = await readFile(await builtHomePath(), 'utf8')
const build = worker.match(/notice-lens-shell-([a-f0-9-]{36})/)?.[1]
if (!build || !html.includes('data-build="' + build + '"'))
  throw Error('Offline shell and app versions disagree')
for (const [, path] of html.matchAll(
  /(?:src|href)="(\/_next\/static\/[^"?]+\.(?:js|css|woff2))(?:\?[^"]*)?"/g,
)) {
  if (!urls.includes(path)) throw Error('Missing application asset ' + path)
}
