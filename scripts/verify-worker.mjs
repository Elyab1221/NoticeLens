import { readFile, access } from 'node:fs/promises'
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
