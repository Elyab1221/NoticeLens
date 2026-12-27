/* Never cache a document, object URL, API call, or arbitrary navigation. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = event.notification.data?.target
  const safe = /^(?:notice\/[\w-]+\/dates|planner|reminders|settings\/reminders)$/.test(target)
    ? target
    : 'overview'
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window' })
      const current = windows.find((w) => new URL(w.url).pathname === '/')
      if (current) {
        // A hash navigation preserves an unsaved scan and session-only API key.
        current.postMessage({ type: 'nl:open', target: safe })
        // Routing still works when the browser declines to raise this tab.
        await current.focus().catch(() => {})
      } else {
        await self.clients.openWindow('/#' + safe)
      }
    })(),
  )
})

// A browser may replace an existing push address while all windows are
// closed. Rebind only previously authorized future times. Never create a
// subscription or prompt from the worker. A missing subscription needs an
// explicit renewal from Settings.
function withDevicePlan(change) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('noticelens')
    req.onupgradeneeded = () => req.transaction.abort()
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('delivery')) {
        db.close()
        resolve(null)
        return
      }
      const tx = db.transaction('delivery', change ? 'readwrite' : 'readonly')
      const store = tx.objectStore('delivery')
      const get = store.get('device')
      get.onsuccess = () => {
        if (change && get.result) store.put(change(get.result))
      }
      tx.oncomplete = () => {
        db.close()
        resolve(get.result)
      }
      tx.onabort = () => {
        db.close()
        reject(tx.error)
      }
    }
  })
}

async function rebindPush(subscription) {
  const plan = await withDevicePlan()
  if (!plan?.enabled || !plan.handle || !subscription || Notification.permission !== 'granted')
    return
  const current = await self.registration.pushManager.getSubscription()
  if (subscription.endpoint !== current?.endpoint) return
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(subscription.endpoint),
  )
  const endpointId = Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join(
    '',
  )
  if (endpointId === plan.endpointId) return
  const times = plan.scheduled.filter(
    (at) => at > Date.now() && plan.alarms.some((a) => a.at === at),
  )
  if (!times.length) return
  const response = await fetch('/api/reminders', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'content-type': 'application/json', 'x-noticelens': 'reminders' },
    body: JSON.stringify({
      action: 'schedule',
      endpoint: subscription.endpoint,
      times,
      previous: plan.handle,
    }),
    signal: AbortSignal.timeout(25000),
  })
  if (!response.ok) return
  const { handle } = await response.json()
  if (typeof handle === 'string')
    await withDevicePlan((live) =>
      live.handle === plan.handle && live.enabled
        ? { ...live, endpointId, handle, scheduled: times }
        : live,
    )
}
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const rebind = () => rebindPush(event.newSubscription)
        if (navigator.locks) await navigator.locks.request('nl-delivery', rebind)
        else await rebind()
      } finally {
        const windows = await self.clients.matchAll({ type: 'window' })
        for (const page of windows) page.postMessage({ type: 'nl:subscription' })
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
      const stores = ['delivery', 'reminders', 'notices']
      if (db.objectStoreNames.contains('tasks')) stores.push('tasks')
      const tx = db.transaction(stores, 'readwrite')
      const current = tx.objectStore('delivery').get('device')
      const receipts = tx.objectStore('reminders')
      const now = Date.now()
      const ids = []
      const claims = []
      current.onsuccess = () => {
        for (const alarm of current.result?.alarms || []) {
          if (alarm.at > now + 5000 || now - alarm.at > 3600000) continue
          const source = alarm.noticeId.startsWith('task-') ? 'tasks' : 'notices'
          if (!stores.includes(source)) continue
          const exists = tx.objectStore(source).getKey(alarm.noticeId)
          exists.onsuccess = () => {
            if (!exists.result) return
            const previous = receipts.get(alarm.receipt)
            previous.onsuccess = () => {
              if (
                previous.result?.dismissed ||
                previous.result?.sent ||
                (previous.result?.snoozedUntil && previous.result.snoozedUntil !== alarm.at)
              )
                return
              const claim = {
                ...previous.result,
                id: alarm.receipt,
                noticeId: alarm.noticeId,
                sent: true,
                delivery: now,
              }
              receipts.put(claim)
              claims.push(claim)
              ids.push(alarm.noticeId)
            }
          }
        }
      }
      tx.oncomplete = () => {
        db.close()
        resolve({ ids, claims, am: current.result?.language === 'am' })
      }
      tx.onabort = () => {
        db.close()
        reject(tx.error)
      }
    }
  })
}

function releaseFailedClaims(claims) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('noticelens')
    open.onupgradeneeded = () => open.transaction.abort()
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('reminders', 'readwrite')
      const store = tx.objectStore('reminders')
      for (const claim of claims) {
        const req = store.get(claim.id)
        req.onsuccess = () => {
          if (req.result?.delivery === claim.delivery) store.put({ ...req.result, sent: false })
        }
      }
      tx.oncomplete = () => {
        db.close()
        resolve()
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
      try {
        await self.registration.showNotification(
          am ? 'NoticeLens · የቀነ ገደብ ማስታወሻ' : 'NoticeLens · Deadline reminder',
          {
            body: am
              ? 'ቀነ ገደቡን ለማየት የተቀመጡ ማስታወቂያዎችዎን ይክፈቱ።'
              : 'Open NoticeLens to check your upcoming reminders.',
            icon: '/icon-192.png',
            tag: 'nl-deadline-' + (single || 'group'),
            data: {
              target: single
                ? single.startsWith('task-')
                  ? 'planner'
                  : 'notice/' + single + '/dates'
                : 'reminders',
            },
          },
        )
      } catch {
        await releaseFailedClaims(due.claims)
      }
    })(),
  )
})

const shellPrefix = 'notice-lens-shell-'
const build = CACHE.slice(shellPrefix.length)
const isShell = (key) => /^notice-lens-shell-[a-f0-9-]{36}$/.test(key)
const isHTML = (res) =>
  res.status === 200 && !res.redirected && res.headers.get('content-type')?.includes('text/html')

self.addEventListener('message', (event) => {
  if (event.data?.type === 'nl:version') event.source?.postMessage({ type: 'nl:version', build })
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
              if (res.status !== 200 || res.redirected) throw Error('Shell asset unavailable')
              if (url === '/') {
                // A rollout can move the alias between the worker and HTML requests.
                if (
                  !isHTML(res) ||
                  !(await res.clone().text()).includes('data-build="' + build + '"')
                )
                  throw Error('Shell version mismatch')
              } else if (res.headers.get('content-type')?.includes('text/html')) {
                throw Error('Unexpected HTML for an asset')
              }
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
      // Leave the previous assets available for an open reader's lazy imports.
      // HTML always comes from the network or this worker's complete shell.
      const previous = (await caches.keys()).filter((name) => isShell(name) && name !== CACHE)
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      if (windows.length) previous.pop()
      await Promise.all(previous.map((name) => caches.delete(name)))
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
  const chunk = path.startsWith('/_next/static/') && /\.(js|css|woff2)$/.test(path)
  if (
    !chunk &&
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
      if (shell) {
        // Revalidate normal launches too. Never replace one file in a working
        // offline release with HTML from a different release.
        const abort = new AbortController()
        const timeout = cached && setTimeout(() => abort.abort(), 3500)
        try {
          const fresh = await fetch(req, { cache: 'no-store', signal: abort.signal })
          if (isHTML(fresh) || !cached) return fresh
        } catch (error) {
          if (!cached) throw error
        } finally {
          if (timeout) clearTimeout(timeout)
        }
      }
      if (cached) return cached
      if (chunk && !CORE.includes(path)) {
        for (const key of await caches.keys()) {
          if (!isShell(key) || key === CACHE) continue
          const older = await caches.match(path, { cacheName: key })
          if (older) return older
        }
      }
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

// A single-use handoff. Shared bytes stay in memory and never enter the shell cache.
// Keep the worker alive until the new window collects its draft (or the handoff expires).
const shares = new Map()
self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  if (req.method !== 'POST' || url.origin !== location.origin || url.pathname !== '/share') return
  let finish
  const claimed = new Promise((resolve) => {
    finish = resolve
  })
  event.waitUntil(claimed)
  const redirect = (token) =>
    Response.redirect(new URL('/#planner/share/' + token, location.origin), 303)
  event.respondWith(
    (async () => {
      try {
        if (
          Number(req.headers.get('content-length')) > 13 * 1024 * 1024 ||
          !req.headers.get('content-type')?.startsWith('multipart/form-data')
        )
          throw Error()
        const form = await req.formData()
        const files = form.getAll('attachment').filter((f) => f instanceof File && f.size)
        const text = ['text', 'title', 'url']
          .map((k) => form.get(k))
          .filter((v) => typeof v === 'string' && v.trim())
          .join('\n')
        if (
          files.length > 1 ||
          files[0]?.size > 12 * 1024 * 1024 ||
          text.length > 12000 ||
          (!text && !files.length) ||
          shares.size >= 4
        )
          throw Error()
        const token = crypto.randomUUID()
        const timer = setTimeout(() => {
          shares.delete(token)
          finish()
        }, 45000)
        shares.set(token, {
          payload: { text, file: files[0] },
          done() {
            clearTimeout(timer)
            finish()
          },
        })
        return redirect(token)
      } catch {
        finish()
        return redirect('invalid')
      }
    })(),
  )
})
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'nl:claim-share' || !event.ports[0]) return
  const token = event.data.token
  const share = shares.get(token)
  event.ports[0].postMessage(share?.payload || null)
  shares.delete(token)
  share?.done()
})
