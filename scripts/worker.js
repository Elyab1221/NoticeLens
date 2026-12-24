/* Never cache a document, object URL, API call, or arbitrary navigation. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = event.notification.data?.target
  const safe = /^(?:notice\/[\w-]+\/dates|reminders|settings\/reminders)$/.test(target)
    ? target
    : 'overview'
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window' })
      const current = windows.find((w) => new URL(w.url).pathname === '/')
      if (current) {
        // A hash navigation preserves an unsaved scan and session-only API key.
        await current.focus()
        current.postMessage({ type: 'nl:open', target: safe })
      } else {
        await self.clients.openWindow('/#' + safe)
      }
    })(),
  )
})

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      try {
        for (let i = 0; i < CORE.length; i += 6) {
          await Promise.all(
            CORE.slice(i, i + 6).map(async (url) => {
              const res = await fetch(url, {
                cache: 'reload',
                credentials: 'same-origin',
                redirect: 'error',
              })
              if (
                res.status !== 200 ||
                (!res.headers.get('content-type')?.includes('text/html') && url === '/')
              )
                throw Error('Shell unavailable')
              await cache.put(url, res)
            }),
          )
        }
        await self.skipWaiting()
      } catch (e) {
        await caches.delete(CACHE)
        throw e
      }
    })(),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith('notice-lens-shell-') && name !== CACHE) await caches.delete(name)
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('fetch', (event) => {
  const req = event.request
  const u = new URL(req.url)
  if (req.method !== 'GET' || u.origin !== location.origin || req.headers.has('range')) return
  const path = u.pathname
  const shell = path === '/' && req.mode === 'navigate'
  if (
    !shell &&
    (!CORE.includes(path) || path === '/') &&
    !/^\/engine\/(?:ocr\.js|(?:amh|eng)\.traineddata|tesseract-core(?:-simd|-relaxedsimd)?-lstm\.wasm\.js|(?:standard_fonts|wasm|cmaps)\/[\w.-]+)$/.test(
      path,
    )
  )
    return
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      const cached = await cache.match(path)
      if (cached) return cached
      const res = await fetch(req)
      if (res.status === 200 && !res.redirected && !u.search && path.startsWith('/engine/')) {
        try {
          await cache.put(path, res.clone())
        } catch {
          /* Reading can continue without runtime caching. */
        }
      }
      return res
    })(),
  )
})
