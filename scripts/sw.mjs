import { readFile, writeFile, readdir } from 'node:fs/promises'
import { join, sep } from 'node:path'
import { randomUUID } from 'node:crypto'

export async function writeWorker(distDir, projectDir) {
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
      JSON.stringify('notice-lens-shell-' + randomUUID()) +
      ', CORE=' +
      JSON.stringify(core) +
      ';\n' +
      worker,
  )
  console.log('Generated offline worker for ' + core.length + ' app assets')
}
