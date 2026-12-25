'use client'

import { useEffect, useState } from 'react'
import { Cloud, RefreshCw } from 'lucide-react'
import { Button } from './ui/button'
import { useLanguage } from './common'
import { useReminders } from './reminders'

export function BackgroundAlerts() {
  const { t } = useLanguage()
  const { prefs, save, sync, retry, online, permission } = useReminders()
  const [config, configure] = useState<{ key: string; manager: PushManager }>()
  const [pending, wait] = useState(false)
  const [error, fail] = useState(false)
  const active = prefs.background
  useEffect(() => {
    if (
      !online ||
      !prefs.browser ||
      permission !== 'granted' ||
      !('PushManager' in window) ||
      !navigator.serviceWorker
    )
      return
    let current = true
    async function load() {
      try {
        const reg = await navigator.serviceWorker.ready
        if (!reg?.active || !reg.pushManager) return
        const res = await fetch('/api/reminders', { cache: 'no-store' })
        const { publicKey } = await res.json()
        if (current && publicKey) configure({ key: publicKey, manager: reg.pushManager })
      } catch {
        if (current) configure(undefined)
      }
    }
    void load()
    return () => {
      current = false
    }
  }, [online, prefs.browser, permission])

  async function enable() {
    if (!config) return
    fail(false)
    wait(true)
    try {
      const chars = atob(config.key.replace(/-/g, '+').replace(/_/g, '/'))
      const applicationServerKey = Uint8Array.from(chars, (c) => c.charCodeAt(0))
      const subscription = await config.manager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      })
      if (!save({ ...prefs, background: true })) {
        await subscription.unsubscribe()
        throw Error('Storage unavailable')
      }
      retry()
    } catch {
      fail(true)
    } finally {
      wait(false)
    }
  }

  if (
    (!prefs.browser || permission !== 'granted' || (!active && !config)) &&
    sync !== 'waiting' &&
    sync !== 'error'
  )
    return null
  const feedback = error
    ? t(
        'Could not subscribe. Keep device alerts on and try again.',
        'ማሳወቂያው አልነቃም። የመሣሪያ ማሳወቂያዎችን አብርተው ዳግም ይሞክሩ።',
      )
    : sync === 'waiting'
      ? t('Waiting for a connection to update background alerts.', 'ማሳወቂያዎችን ለማዘመን ግንኙነት በመጠበቅ ላይ።')
      : sync === 'error'
        ? t(
            'Background schedule could not update. In-app reminders still work.',
            'መርሐ ግብሩ አልታደሰም። በመተግበሪያው ውስጥ ማስታወሻዎች ይሰራሉ።',
          )
        : !active
          ? ''
          : sync === 'expired'
            ? t(
                'Subscription expired. Enable background alerts again.',
                'ምዝገባው አብቅቷል። ማሳወቂያዎችን ዳግም ያብሩ።',
              )
            : sync === 'ready'
              ? t('Background alerts are on.', 'የዳራ ማሳወቂያዎች በርተዋል።')
              : sync === 'limit'
                ? t(
                    'Background delivery covers up to 24 alerts per hour and 366 times within two years. Reopen NoticeLens to refresh the schedule.',
                    'በሁለት ዓመት ውስጥ ለሚቀጥሉት 366 የማሳወቂያ ቀናት ብቻ ይሰራል።',
                  )
                : t('Updating background alerts…', 'ማሳወቂያዎችን በማዘመን ላይ…')
  return (
    <div className="reminder-option">
      <h3>{t('Background alerts · online', 'የዳራ ማሳወቂያዎች · በበይነመረብ')}</h3>
      <p>
        {t(
          'Receive alerts even with the app closed. This shares only your browser’s push address and alert times with the NoticeLens scheduler on Vercel. Changes sync when you reconnect. Delivery depends on your browser and network.',
          'መተግበሪያው ተዘግቶም ማሳወቂያ ያግኙ። የአሳሽዎ የማሳወቂያ አድራሻና የማሳወቂያ ሰዓቶች ብቻ በVercel ላይ ላለው NoticeLens ይላካሉ። በይነመረብ ሲገኝ ለውጦች ይታደሳሉ። አቅርቦቱ በአሳሹና በግንኙነትዎ ላይ ይወሰናል።',
        )}
      </p>
      <div className="buttons">
        {active && (
          <Button
            variant="outline"
            onClick={() => {
              fail(false)
              save({ ...prefs, background: false })
            }}
          >
            {t('Turn off background alerts', 'የዳራ ማሳወቂያዎችን አጥፋ')}
          </Button>
        )}
        {(!active || sync === 'expired') && config && (
          <Button variant="outline" onClick={enable} disabled={!online || pending}>
            <Cloud />
            {t('Enable background alerts', 'የዳራ ማሳወቂያዎችን አብራ')}
          </Button>
        )}
        {sync === 'error' && (
          <Button variant="ghost" onClick={retry} disabled={!online}>
            <RefreshCw />
            {t('Retry', 'ዳግም ሞክር')}
          </Button>
        )}
      </div>
      <p role="status">{feedback}</p>
    </div>
  )
}
