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

// A remote wake has no payload. Only the locally saved plan can select an alert.
// Never load a document or accept a remote title, message, destination or URL.
function claimDueAlarms() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('noticelens')
    open.onupgradeneeded = () => open.transaction.abort()
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      if (!db.objectStoreNames.contains('delivery')) {
        db.close()
        resolve(null)
        return
      }
      const tx = db.transaction(['delivery', 'reminders', 'notices'], 'readwrite')
      const current = tx.objectStore('delivery').get('device')
      const receipts = tx.objectStore('reminders')
      const now = Date.now()
      const ids = []
      current.onsuccess = () => {
        for (const alarm of current.result?.alarms || []) {
          if (alarm.at > now + 5000 || now - alarm.at > 3600000) continue
          const exists = tx.objectStore('notices').getKey(alarm.noticeId)
          exists.onsuccess = () => {
            if (!exists.result) return
            const previous = receipts.get(alarm.receipt)
            previous.onsuccess = () => {
              if (previous.result?.dismissed || previous.result?.sent) return
              receipts.put({ id: alarm.receipt, noticeId: alarm.noticeId, sent: true })
              ids.push(alarm.noticeId)
            }
          }
        }
      }
      tx.oncomplete = () => {
        db.close()
        resolve({ ids, am: current.result?.language === 'am' })
      }
      tx.onabort = () => {
        db.close()
        reject(tx.error)
      }
    }
  })
}

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      const due = await claimDueAlarms()
      if (!due?.ids.length) return
      const { ids, am } = due
      const single = ids.length === 1 ? ids[0] : null
      await self.registration.showNotification(
        am ? 'NoticeLens · የቀነ ገደብ ማስታወሻ' : 'NoticeLens · Deadline reminder',
        {
          body: am
            ? 'ቀነ ገደቡን ለማየት የተቀመጡ ማስታወቂያዎችዎን ይክፈቱ።'
            : 'Check your saved notices for an upcoming deadline.',
          icon: '/icon-192.png',
          tag: 'nl-deadline-' + (single || 'group'),
          data: { target: single ? 'notice/' + single + '/dates' : 'reminders' },
        },
      )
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
