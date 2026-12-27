'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { useLanguage } from './common'
import { Button } from './ui/button'

const current = process.env.NEXT_PUBLIC_NOTICE_BUILD
const cacheName = (id: string) => 'notice-lens-shell-' + id

export function useAppUpdate() {
  const [ready, setReady] = useState(false)
  const [available, setAvailable] = useState('')
  const [status, setStatus] = useState<'idle' | 'checking' | 'current' | 'failed'>('idle')
  const lastCheck = useRef(0)
  const check = useCallback(async (manual = true) => {
    if (!navigator.onLine || !navigator.serviceWorker) return
    lastCheck.current = Date.now()
    if (manual) setStatus('checking')
    try {
      const registration = await navigator.serviceWorker.getRegistration()
      if (!registration) throw Error()
      await registration.update()
      const next = registration.installing
      if (next) {
        await new Promise<void>((resolve, reject) => {
          const changed = () => {
            if (!['activated', 'redundant'].includes(next.state)) return
            next.removeEventListener('statechange', changed)
            if (next.state === 'activated') resolve()
            else reject(Error())
          }
          next.addEventListener('statechange', changed)
          changed()
        })
      }
      navigator.serviceWorker.controller?.postMessage({ type: 'nl:version' })
      if (manual) setStatus('current')
    } catch {
      if (manual) setStatus('failed')
    }
  }, [])

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !navigator.serviceWorker) return
    const workers = navigator.serviceWorker
    let disposed = false
    let changed = false
    const ask = () => workers.controller?.postMessage({ type: 'nl:version' })
    const controller = () => {
      changed = true
      ask()
    }
    const version = async (event: MessageEvent) => {
      const { type, build } = event.data || {}
      if (
        type !== 'nl:version' ||
        event.source !== workers.controller ||
        !current ||
        !/^[a-f0-9-]{36}$/.test(build)
      )
        return
      try {
        // A network-first launch may already be newer than the controlling
        // worker. Never invite a refresh back to an older offline copy.
        const matching = !!(await caches.match('/', { cacheName: cacheName(build) }))
        const names = await caches.keys()
        const running = names.indexOf(cacheName(current))
        const replacement =
          build !== current &&
          (changed || (running >= 0 && names.indexOf(cacheName(build)) > running))
        if (disposed || event.source !== workers.controller) return
        setReady(matching && (build === current || replacement))
        setAvailable(matching && replacement ? build : '')
      } catch {
        if (!disposed) setReady(false)
      }
    }
    const resume = () => {
      if (document.visibilityState !== 'visible') return
      ask()
      if (Date.now() - lastCheck.current > 60000) void check(false)
    }
    const reconnect = () => void check(false)
    workers.addEventListener('controllerchange', controller)
    workers.addEventListener('message', version)
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('pageshow', resume)
    window.addEventListener('online', reconnect)
    const interval = window.setInterval(resume, 60 * 60 * 1000)
    lastCheck.current = Date.now()
    workers
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((reg) => {
        if (disposed) return
        ask()
        if (reg.active && !reg.installing) void check(false)
      })
      .catch(ask)
    workers.ready
      .then(() => {
        if (!disposed) ask()
      })
      .catch(() => {})
    return () => {
      disposed = true
      workers.removeEventListener('controllerchange', controller)
      workers.removeEventListener('message', version)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('pageshow', resume)
      window.removeEventListener('online', reconnect)
      window.clearInterval(interval)
    }
  }, [check])
  return { ready, available, status, check }
}

type Update = ReturnType<typeof useAppUpdate>

export function UpdateNotice({ update, blocked }: { update: Update; blocked: boolean }) {
  const { t } = useLanguage()
  const [hidden, hide] = useState('')
  if (!update.available || update.available === hidden) return null
  return (
    <div className="update-notice" role="status">
      <span>
        <strong>{t('NoticeLens update ready.', 'የNoticeLens ዝማኔ ዝግጁ ነው።')}</strong>{' '}
        {blocked
          ? t('Finish or save your work first.', 'በመጀመሪያ ሥራዎን ያጠናቅቁ ወይም ያስቀምጡ።')
          : t(
              'Refresh to use the new version. Your saved notices will stay on this device.',
              'አዲሱን ስሪት ለመጠቀም ያድሱ። የተቀመጡ ማስታወቂያዎች በዚህ መሣሪያ ይቆያሉ።',
            )}
      </span>
      <Button size="sm" disabled={blocked} onClick={() => location.reload()}>
        <RefreshCw />
        {t('Refresh app', 'መተግበሪያውን ያድሱ')}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => hide(update.available)}>
        {t('Later', 'በኋላ')}
      </Button>
    </div>
  )
}

export function UpdateSettings({
  update,
  blocked,
  online,
}: {
  update: Update
  blocked: boolean
  online: boolean
}) {
  const { t } = useLanguage()
  const { available, status, check } = update
  if (process.env.NODE_ENV !== 'production') return null
  return (
    <div className="app-version">
      <span>
        {t('App version', 'የመተግበሪያ ስሪት')} <code>{current?.slice(0, 8)}</code>
      </span>
      {available ? (
        <Button variant="outline" disabled={blocked} onClick={() => location.reload()}>
          {t('Refresh to update', 'ለማዘመን ያድሱ')}
        </Button>
      ) : (
        <Button
          variant="outline"
          disabled={!online || status === 'checking'}
          onClick={() => void check()}
        >
          {status === 'checking'
            ? t('Checking…', 'በማረጋገጥ ላይ…')
            : t('Check for updates', 'ዝማኔ ይፈልጉ')}
        </Button>
      )}
      <span role="status">
        {available
          ? blocked
            ? t('Save your work first.', 'መጀመሪያ ሥራዎን ያስቀምጡ።')
            : ''
          : !online
            ? t('Connect to check for updates.', 'ዝማኔ ለመፈለግ በይነመረብ ያገናኙ።')
            : status === 'failed'
              ? t('Update check failed. Try again.', 'ማረጋገጥ አልተቻለም። ዳግም ይሞክሩ።')
              : status === 'current' && update.ready
                ? t('Up to date.', 'የቅርብ ጊዜ ስሪት ነው።')
                : ''}
      </span>
    </div>
  )
}
