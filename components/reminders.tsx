'use client'

import { dateHeading } from '@/lib/calendar-dates'
import { sourceReference } from '@/lib/types'
import { useLiveQuery } from 'dexie-react-hooks'
import { Bell, BellOff, CalendarClock, ChevronRight, Settings2, X } from 'lucide-react'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  defaultReminders,
  deadlinesFor,
  dueLabel,
  localDay,
  reminderPreferences,
  schedule,
  type Reminder,
  type ReminderPreferences,
} from '@/lib/reminders'
import { taskSchedule, taskAlarms } from '@/lib/planner'
import { savedTasks, markReminders, reminderReceipts, setting, setSetting } from '@/lib/database'
import { notificationPermission, notifyDevice, type Permission } from '@/lib/device-alerts'
import type { Notice } from '@/lib/types'
import { alarmPlan, syncDelivery, type SyncState } from '@/lib/background-reminders'
import { useLanguage } from './common'
import { Dialog } from './ui/dialog'
import { Button } from './ui/button'

function useSchedule(items: Notice[], loaded: boolean, online: boolean) {
  const { t, language } = useLanguage()
  const [sync, status] = useState<SyncState>('off')
  const [attempt, retry] = useState(0)
  const [clock, tick] = useState(0)
  const [prefs, configure] = useState(defaultReminders)
  const [permission, setPermission] = useState<Permission>('unsupported')
  const [open, show] = useState(false)
  const [error, report] = useState<'storage' | 'device' | ''>('')
  const savedPlans = useLiveQuery(savedTasks, [])
  const tasks = useMemo(() => savedPlans || [], [savedPlans])
  const receipts = useLiveQuery(reminderReceipts, [])
  const [hidden, hide] = useState<string[]>([])

  useEffect(() => {
    function refresh() {
      tick(Date.now())
      setPermission(notificationPermission())
    }
    function read() {
      configure(reminderPreferences(setting('reminders')))
      refresh()
    }
    function changed(e: StorageEvent) {
      if (!e.key || e.key === 'nl:reminders') read()
    }
    read()
    window.addEventListener('storage', changed)
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('storage', changed)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  useEffect(() => {
    if (!clock) return
    // Align to a minute boundary. A suspended tab checks again as soon as it resumes.
    const timer = window.setTimeout(() => tick(Date.now()), 60000 - (Date.now() % 60000) + 10)
    return () => window.clearTimeout(timer)
  }, [clock])
  const today = localDay(new Date(clock))
  const clockReady = clock > 0
  const dates = useMemo(
    () => (clockReady && receipts ? deadlinesFor(items, today, receipts) : []),
    [items, today, clockReady, receipts],
  )
  const hydrated = clock > 0 && loaded && Array.isArray(savedPlans) && receipts !== undefined
  const zoneOffset = new Date(clock).getTimezoneOffset()
  useEffect(() => {
    if (!hydrated) return
    let current = true
    const enabled = prefs.enabled && prefs.background && permission === 'granted' && !!receipts
    if (enabled) status('syncing')
    const now = Date.now()
    const alarms = enabled
      ? [...alarmPlan(dates, prefs, now), ...taskAlarms(tasks, now)].sort((a, b) => a.at - b.at)
      : []
    void syncDelivery(enabled, alarms, language, () => current)
      .then((value) => {
        if (current) status(value)
      })
      .catch(() => {
        if (current) status('error')
      })
    return () => {
      current = false
    }
  }, [hydrated, online, language, prefs, dates, tasks, permission, zoneOffset, attempt, receipts])

  const { due, next } = useMemo(() => {
    const notices = schedule(dates, prefs, clock)
    if (!prefs.enabled || !clock) return notices
    const personal = taskSchedule(tasks, clock)
    return {
      due: [...notices.due, ...personal.due].sort((a, b) => a.at - b.at),
      next: [...notices.next, ...personal.next].sort((a, b) => a.at - b.at),
    }
  }, [dates, tasks, prefs, clock])
  const active = due.filter(
    (r) =>
      receipts !== undefined && !receipts?.get(r.receipt)?.dismissed && !hidden.includes(r.receipt),
  )
  const unsent = useMemo(
    () =>
      due.filter(
        (r) =>
          !hidden.includes(r.receipt) &&
          !receipts?.get(r.receipt)?.dismissed &&
          !receipts?.get(r.receipt)?.sent,
      ),
    [due, hidden, receipts],
  )

  useEffect(() => {
    if (
      !prefs.browser ||
      permission !== 'granted' ||
      !receipts ||
      !unsent.length ||
      error === 'device'
    )
      return
    void markReminders(unsent, 'sent')
      .then(async (claimed) => {
        if (claimed.length) await notifyDevice(t, claimed)
      })
      .catch(() => report('device'))
  }, [unsent, permission, prefs, receipts, error, t])

  function save(settings: ReminderPreferences) {
    const normalized = reminderPreferences(JSON.stringify(settings))
    const ok = setSetting('reminders', JSON.stringify(normalized))
    configure(!ok && normalized.background ? { ...normalized, background: false } : normalized)
    tick(Date.now())
    setPermission(notificationPermission())
    report(ok ? '' : 'storage')
    return ok
  }
  async function dismiss(events: Reminder[]) {
    try {
      await markReminders(events, 'dismissed')
    } catch {
      hide((h) => [...h, ...events.map((r) => r.receipt)])
      report('storage')
    }
  }
  return {
    tasks,
    taskStorage: savedPlans !== null,
    prefs,
    online,
    sync,
    retry: () => retry((v) => v + 1),
    save,
    error: receipts === null ? 'storage' : error,
    permission,
    setPermission,
    active,
    next,
    receipts,
    dates,
    today,
    dismiss,
    open,
    show,
  }
}
const Context = createContext<ReturnType<typeof useSchedule> | null>(null)

export function useReminders() {
  const value = useContext(Context)
  if (!value) throw Error('Reminders need a workspace')
  return value
}

export function ReminderProvider({
  items,
  children,
  route,
  loaded,
  online,
}: {
  items: Notice[]
  loaded: boolean
  online: boolean
  children: ReactNode
  route: string
}) {
  const value = useSchedule(items, loaded, online)
  const { show } = value
  useEffect(() => {
    if (route === 'reminders') {
      location.replace('#overview')
      show(true)
    }
    if (route === 'settings/reminders') {
      const id = requestAnimationFrame(() => {
        const heading = document.getElementById('reminders')
        heading?.focus({ preventScroll: true })
        heading?.scrollIntoView({ block: 'start' })
      })
      return () => cancelAnimationFrame(id)
    }
  }, [route, show])
  return (
    <Context.Provider value={value}>
      {children}
      <ReminderCenter />
    </Context.Provider>
  )
}

export function ReminderBell() {
  const { t } = useLanguage()
  const { active, show, prefs } = useReminders()
  const label = t('Deadline reminders', 'የቀነ ገደብ ማስታወሻዎች')
  return (
    <Button
      className="reminder-bell"
      variant="ghost"
      size="icon"
      title={label}
      aria-label={label + (active.length ? ' · ' + active.length : '')}
      aria-haspopup="dialog"
      onClick={() => show(true)}
    >
      {prefs.enabled ? <Bell /> : <BellOff />}
      {!!active.length && <span>{active.length > 9 ? '9+' : active.length}</span>}
    </Button>
  )
}

export function ReminderBanner() {
  const { t } = useLanguage()
  const { active, today, show, dismiss } = useReminders()
  const [first] = active
  if (!first) return null
  return (
    <div className="reminder-banner">
      <Bell aria-hidden="true" />
      <button type="button" onClick={() => show(true)} aria-haspopup="dialog">
        <span role="status">
          <b>{dueLabel(first.iso, today, t)}</b> · {first.notice.title}
          {active.length > 1 &&
            t(' and ' + (active.length - 1) + ' more', ' እና ' + (active.length - 1) + ' ተጨማሪ')}
        </span>
        <strong>
          {t('Review', 'ይመልከቱ')}
          <ChevronRight />
        </strong>
      </button>
      <Button
        size="icon"
        variant="ghost"
        onClick={() => void dismiss([first])}
        aria-label={t('Dismiss reminder for ', 'ማስታወሻውን ዝጋ ') + first.notice.title}
      >
        <X />
      </Button>
    </div>
  )
}

export function ReminderSettingsLink({ onClick }: { onClick?: () => void }) {
  const { t } = useLanguage()
  return (
    <Button variant="link" asChild>
      <a
        href="#settings/reminders"
        onClick={() => {
          onClick?.()
          if (location.hash === '#settings/reminders') document.getElementById('reminders')?.focus()
        }}
      >
        <Settings2 />
        {t('Reminder settings', 'የማስታወሻ ቅንብሮች')}
      </a>
    </Button>
  )
}

function ReminderCenter() {
  const { t, language } = useLanguage()
  const { active, next, today, open, show, prefs, dismiss, error } = useReminders()
  const close = () => show(false)
  const description = !prefs.enabled
    ? t('Reminders are turned off on this device.', 'በዚህ መሣሪያ ላይ ማስታወሻዎች ጠፍተዋል።')
    : active.length
      ? t('Review the details before marking a task complete.', 'ተግባሩን ከማጠናቀቅዎ በፊት ዝርዝሩን ያረጋግጡ።')
      : next.length
        ? t(
            'You’re up to date. Your next reminders are below.',
            'ሁሉንም አይተዋል። የሚቀጥሉት ማስታወሻዎች ከታች አሉ።',
          )
        : t(
            'No reminders right now. Create a task or save a notice with a clear upcoming deadline.',
            'አሁን ማስታወሻ የለም። ተግባር ይፍጠሩ ወይም ቀነ ገደብ ያለውን ማስታወቂያ ያስቀምጡ።',
          )
  function row(r: Reminder, current: boolean) {
    const label = t('Dismiss reminder for ', 'ማስታወሻውን ዝጋ ') + r.notice.title
    return (
      <li key={r.receipt}>
        <a href={r.task ? '#planner' : '#notice/' + r.notice.id + '/dates'} onClick={close}>
          <span>
            {current
              ? dueLabel(r.iso, today, t)
              : new Date(r.at).toLocaleString(language === 'am' ? 'am-ET-u-ca-gregory' : 'en-GB', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  hourCycle: 'h23',
                })}
          </span>
          <b>{r.notice.title}</b>
          <small>
            {r.task ? (
              r.iso + ' · ' + r.task.time
            ) : (
              <>
                {t('Deadline', 'ቀነ ገደብ')} · {dateHeading(r.fact.value, t)} ·{' '}
                {sourceReference(r.notice, r.fact.page, t)}
              </>
            )}
          </small>
        </a>
        {current && (
          <Button
            variant="ghost"
            size="icon"
            title={label}
            aria-label={label}
            onClick={() => void dismiss([r])}
          >
            <X />
          </Button>
        )}
      </li>
    )
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      close={t('Close', 'ዝጋ')}
      title={t('Deadline reminders', 'የቀነ ገደብ ማስታወሻዎች')}
      description={description}
    >
      {!!active.length && <ul className="reminder-list">{active.map((r) => row(r, true))}</ul>}
      {!!next.length && (
        <>
          <h3 className="next-reminders">
            <CalendarClock />
            {t('Scheduled on this device', 'በዚህ መሣሪያ የታቀዱ')}
          </h3>
          <ul className="reminder-list upcoming">{next.map((r) => row(r, false))}</ul>
        </>
      )}
      {error && (
        <p role="alert">
          {error === 'storage'
            ? t('Changes only apply to this session.', 'ለውጦች ለዚህ ጊዜ ብቻ ናቸው።')
            : t(
                'Device alert failed. In-app reminders still work.',
                'የመሣሪያው ማሳወቂያ አልተላከም። በመተግበሪያው ውስጥ ማስታወሻዎች ይሰራሉ።',
              )}
        </p>
      )}
      <div className="buttons reminder-actions">
        <Button asChild variant="outline">
          <a href="#planner" onClick={close}>
            {t('Open planner', 'ዕቅድ ይክፈቱ')}
          </a>
        </Button>
        <ReminderSettingsLink onClick={close} />
        {active.length > 1 && (
          <Button variant="ghost" size="sm" onClick={() => void dismiss(active)}>
            {t('Dismiss all', 'ሁሉንም ዝጋ')}
          </Button>
        )}
      </div>
    </Dialog>
  )
}
