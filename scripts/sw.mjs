import { existsSync } from 'node:fs'
import { readFile, writeFile, readdir } from 'node:fs/promises'
import { join, sep } from 'node:path'

// Next 16 writes only the route-cache copy of a prerendered page when a
// deployment adapter is enabled. Match the root route, never a nested page.
export async function builtHomePath(distDir = '.next') {
  const server = join(distDir, 'server')
  const standard = join(server, 'app', 'index.html')
  if (existsSync(standard)) return standard
  const cache = join(server, 'route-cache', 'APP_PAGE')
  const candidates = (await readdir(cache, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(cache, entry.name, '$', 'index.html'))
    .filter((file) => existsSync(file))
  if (candidates.length !== 1) throw Error('Expected one prerendered home page')
  return candidates[0]
}

export async function writeWorker(distDir, projectDir, shellBuild) {
  const staticFiles = (await readdir(join(distDir, 'static'), { recursive: true }))
    .map((f) => f.split(sep).join('/'))
    .filter(
      (f) =>
        /^(chunks|css|media)\/.+\.(js|css|woff2)$/.test(f) &&
        // Server route chunks can contain encoded paths and dynamic segments.
        // They are never used for offline rendering.
        !/(^|\/)(pages|development|api|\.well-known)\//.test(f) &&
        !/\/route-[\da-f]+\.js$/i.test(f),
    )
  const core = [
    '/',
    '/mark.svg',
    '/manifest.webmanifest',
    '/icon-192.png',
    '/icon-512.png',
    '/apple-touch-icon.png',
    '/highlands.webp',
    '/student-reading.webp',
    '/engine/pdf.worker.min.mjs',
    ...staticFiles.map((f) => '/_next/static/' + f),
  ]
  const worker = await readFile(join(projectDir, 'scripts/worker.js'), 'utf8')
  await writeFile(
    join(projectDir, 'public/sw.js'),
    'const CACHE=' +
      JSON.stringify('notice-lens-shell-' + shellBuild) +
      ', CORE=' +
      JSON.stringify(core) +
      ';\n' +
      worker,
  )
  console.log('Generated offline worker for ' + core.length + ' app assets')
}
