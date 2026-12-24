import { readFile, access } from 'node:fs/promises'
const worker = await readFile('public/sw.js', 'utf8')
if (
  !worker.includes('notice-lens-shell-') ||
  !worker.includes('/_next/static/chunks/app/') ||
  !worker.includes('.css')
)
  throw Error('The offline worker was not built')
const urls = JSON.parse(worker.split('CORE=')[1].split(';')[0])
for (const url of urls) {
  if (url === '/') continue
  await access(url.startsWith('/_next/') ? url.replace('/_next/', '.next/') : 'public' + url)
}
