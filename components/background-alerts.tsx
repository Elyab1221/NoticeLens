'use client'

import { useEffect, useState } from 'react'
import { Cloud, RefreshCw } from 'lucide-react'
import { Button } from './ui/button'
import { useLanguage } from './common'
import { expired } from '@/lib/background-reminders'
import { notificationPermission } from '@/lib/device-alerts'
import { useReminders } from './reminders'

export function BackgroundAlerts() {
  const { t } = useLanguage()
  const { prefs, save, sync, retry, online, permission, setPermission } = useReminders()
  const [config, configure] = useState<{ key: string; manager: PushManager }>()
  const [pending, wait] = useState(false)
  const [error, fail] = useState(false)
  const active = prefs.background
  const [check, refresh] = useState(0)
  const [capability, setCapability] = useState<
    'checking' | 'preparing' | 'delayed' | 'unavailable' | 'failed' | 'ready' | 'unsupported'
  >('checking')
  useEffect(() => {
    if (!online) return
    if (!window.isSecureContext || !('PushManager' in window) || !navigator.serviceWorker) {
      setCapability('unsupported')
      return
    }
    let current = true
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 9000)
    let installTimer: number | undefined
    setCapability('checking')
    configure(undefined)
    async function load() {
      try {
        const res = await fetch('/api/reminders', { cache: 'no-store', signal: controller.signal })
        if (!res.ok) throw Error()
        const { publicKey } = await res.json()
        if (!current) return
        if (!publicKey) {
          setCapability('unavailable')
          return
        }
        // The API is reachable. A first visit can take much longer than the
        // request deadline while the browser prepares the offline application.
        // Keep listening for readiness even after showing the slow-setup hint.
        window.clearTimeout(timer)
        setCapability('preparing')
        installTimer = window.setTimeout(() => {
          if (current) setCapability('delayed')
        }, 45000)
        const reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<never>((_, reject) => {
            if (controller.signal.aborted) reject()
            else controller.signal.addEventListener('abort', () => reject(), { once: true })
          }),
        ])
        if (!current) return
        if (!reg?.active || !reg.pushManager) {
          setCapability('unsupported')
          return
        }
        configure({ key: publicKey, manager: reg.pushManager })
        setCapability('ready')
      } catch {
        if (current) setCapability('failed')
      } finally {
        window.clearTimeout(timer)
        window.clearTimeout(installTimer)
      }
    }
    void load()
    return () => {
      current = false
      window.clearTimeout(timer)
      window.clearTimeout(installTimer)
      controller.abort()
    }
  }, [online, check])
  async function enable() {
    if (
      !config ||
      !prefs.enabled ||
      !prefs.browser ||
      !online ||
      notificationPermission() !== 'granted'
    )
      return
    fail(false)
    wait(true)
    try {
      const chars = atob(config.key.replace(/-/g, '+').replace(/_/g, '/'))
      const applicationServerKey = Uint8Array.from(chars, (c) => c.charCodeAt(0))
      const old = await config.manager.getSubscription()
      if (old && expired(old)) await old.unsubscribe()
      const subscription = await config.manager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      })
      if (expired(subscription)) throw Error()
      if (!save({ ...prefs, background: true })) {
        await subscription.unsubscribe()
        throw Error('Storage unavailable')
      }
      retry()
    } catch {
      setPermission(notificationPermission())
      fail(true)
    } finally {
      wait(false)
    }
  }

  const allowed = permission === 'granted' && prefs.browser && prefs.enabled
  const reason = !prefs.enabled
    ? t('Alerts are paused. Turn on reminders above.', 'ማሳወቂያዎች ቆመዋል። ከላይ ማስታወሻዎችን ያብሩ።')
    : permission === 'denied'
      ? t(
          'Notifications are blocked in site settings. Calendar export is still available.',
          'በአሳሹ ቅንብር ማሳወቂያ ታግዷል። የቀን መቁጠሪያ ፋይል ማውረድ ይችላሉ።',
        )
      : permission === 'unsupported' || capability === 'unsupported'
        ? t(
            'Background alerts are unavailable in this browser. Use calendar export instead.',
            'ይህ አሳሽ የዳራ ማሳወቂያን አይደግፍም። የቀን መቁጠሪያ ፋይል ይጠቀሙ።',
          )
        : !online
          ? t(
              'Background delivery needs a connection. In-app reminders still work offline.',
              'የዳራ ማሳወቂያ በይነመረብ ይፈልጋል። በመተግበሪያው ውስጥ ማስታወሻዎች ይሠራሉ።',
            )
          : capability === 'unavailable'
            ? t(
                'No push scheduler is configured on this site. Use device alerts while open or import a calendar file.',
                'በዚህ ጣቢያ የዳራ ማሳወቂያ አልተዋቀረም። የመሣሪያ ማሳወቂያ ወይም የቀን መቁጠሪያ ፋይል ይጠቀሙ።',
              )
            : capability === 'failed'
              ? t(
                  'Could not verify the background service. Try again.',
                  'የዳራ አገልግሎቱ አልተረጋገጠም። ዳግም ይሞክሩ።',
                )
              : capability === 'checking'
                ? t('Checking background service…', 'የዳራ አገልግሎት በማረጋገጥ ላይ…')
                : capability === 'preparing'
                  ? t(
                      'Preparing background alerts in this browser…',
                      'በዚህ አሳሽ የዳራ ማሳወቂያዎችን በማዘጋጀት ላይ…',
                    )
                  : capability === 'delayed'
                    ? t(
                        'Browser setup is taking longer than usual. If it stalls, reload NoticeLens.',
                        'አሳሹ ለመዘጋጀት ከወትሮው የበለጠ ጊዜ እየወሰደ ነው። ካልተጠናቀቀ NoticeLensን እንደገና ይክፈቱ።',
                      )
                    : !allowed
                      ? t(
                          'Enable device alerts above and allow notifications first.',
                          'በመጀመሪያ ከላይ የመሣሪያ ማሳወቂያዎችን ያብሩና ፈቃድ ይስጡ።',
                        )
                      : ''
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
                    'Some times could not be scheduled. Background alerts must be a minute apart, with up to 24 per hour and 366 times in two years. Reopen NoticeLens to refresh.',
                    'አንዳንድ ሰዓቶች አልተመደቡም። ቢያንስ አንድ ደቂቃ ልዩነት፣ በሰዓት እስከ 24፣ በሁለት ዓመት እስከ 366 ማሳወቂያዎች ይፈቀዳሉ።',
                  )
                : t('Updating background alerts…', 'ማሳወቂያዎችን በማዘመን ላይ…')
  return (
    <div className="reminder-option">
      <h3>{t('Background alerts · online', 'የዳራ ማሳወቂያዎች · በበይነመረብ')}</h3>
      <p>
        {t(
          'When available, Web Push can alert you while the app is closed. Enabling it shares only your browser’s push address and alert times with the NoticeLens scheduler on Vercel. Changes sync when you reconnect. Delivery depends on your browser and network.',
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
        {(!active || sync === 'expired') && allowed && config && !reason && (
          <Button variant="outline" onClick={enable} disabled={!online || pending}>
            <Cloud />
            {t('Enable background alerts', 'የዳራ ማሳወቂያዎችን አብራ')}
          </Button>
        )}
        {(sync === 'error' || capability === 'failed') && (
          <Button
            variant="ghost"
            onClick={() => {
              fail(false)
              refresh((n) => n + 1)
              retry()
            }}
            disabled={!online}
          >
            <RefreshCw />
            {t('Retry', 'ዳግም ሞክር')}
          </Button>
        )}
      </div>
      <p role="status">{sync === 'waiting' ? feedback : reason || feedback}</p>
    </div>
  )
}
