'use client'

import { dateHeading } from '@/lib/calendar-dates'
import { displayTime } from '@/lib/event-time'
import { reminderLabel } from '@/lib/timeline'
import { sourceReference } from '@/lib/types'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Bell,
  BellOff,
  CalendarClock,
  ChevronRight,
  Settings2,
  X,
  AlarmClock,
  Check,
  Undo2,
} from 'lucide-react'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  doneId,
  defaultReminders,
  deadlinesFor,
  dueLabel,
  localDay,
  reminderPreferences,
  schedule,
  type Reminder,
  type ReminderPreferences,
} from '@/lib/reminders'
import { nextDue, taskSchedule, taskAlarms } from '@/lib/planner'
import {
  manageAlert,
  type BellAction,
  type BellUndo,
  releaseAlerts,
  savedTasks,
  markReminders,
  reminderReceipts,
  setting,
  setSetting,
} from '@/lib/database'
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
      const actual = notificationPermission()
      setPermission(actual)
      if (actual !== 'granted' && actual !== 'unsupported') {
        const saved = reminderPreferences(setting('reminders'))
        if (saved.browser || saved.background) {
          const next = { ...saved, browser: false, background: false }
          if (!setSetting('reminders', JSON.stringify(next))) report('storage')
          configure(next)
        }
      }
    }
    function resume() {
      refresh()
      retry((v) => v + 1)
    }
    function fromWorker(e: MessageEvent) {
      if (e.data?.type === 'nl:subscription') resume()
    }
    function read() {
      configure(reminderPreferences(setting('reminders')))
      refresh()
    }
    function changed(e: StorageEvent) {
      if (!e.key || e.key === 'nl:reminders') read()
    }
    read()
    let live = true
    let permissionState: PermissionStatus | undefined
    void navigator.permissions
      ?.query({ name: 'notifications' })
      .then((state) => {
        if (!live) return
        permissionState = state
        state.addEventListener('change', resume)
      })
      .catch(() => {})
    navigator.serviceWorker?.addEventListener('message', fromWorker)
    window.addEventListener('storage', changed)
    window.addEventListener('focus', resume)
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      live = false
      permissionState?.removeEventListener('change', resume)
      navigator.serviceWorker?.removeEventListener('message', fromWorker)
      window.removeEventListener('storage', changed)
      window.removeEventListener('focus', resume)
      window.removeEventListener('pageshow', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  const zoneOffset = new Date(clock).getTimezoneOffset()
  const today = localDay(new Date(clock))
  const clockReady = clock > 0
  const dates = useMemo(
    () => (clockReady && receipts ? deadlinesFor(items, today, receipts) : []),
    [items, today, clockReady, receipts, zoneOffset],
  )
  // Browsers can rotate or revoke subscriptions without a change to the plan.
  // Recheck on focus and periodically while the workspace stays open.
  useEffect(() => {
    if (!prefs.background) return
    const timer = window.setInterval(() => retry((v) => v + 1), 60000)
    return () => window.clearInterval(timer)
  }, [prefs.background])
  const hydrated = clock > 0 && loaded && Array.isArray(savedPlans) && receipts !== undefined
  useEffect(() => {
    if (!hydrated) return
    let current = true
    const enabled = prefs.enabled && prefs.background && permission === 'granted' && !!receipts
    if (enabled) status((s) => (s === 'ready' ? 'ready' : 'syncing'))
    const now = Date.now()
    const alarms = enabled
      ? [...alarmPlan(dates, prefs, now, receipts), ...taskAlarms(tasks, now, receipts)].sort(
          (a, b) => a.at - b.at,
        )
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
    const notices = schedule(dates, prefs, clock, receipts)
    if (!prefs.enabled || !clock) return notices
    const personal = taskSchedule(tasks, clock, receipts)
    return {
      due: [...notices.due, ...personal.due].sort((a, b) => a.at - b.at),
      next: [...notices.next, ...personal.next].sort((a, b) => a.at - b.at),
    }
  }, [dates, tasks, prefs, clock, receipts])
  const at = next[0]?.at
  useEffect(() => {
    if (!clock) return
    const now = Date.now()
    const delay = Math.min(60000 - (now % 60000), at ? Math.max(0, at - now) : 60000)
    const timer = window.setTimeout(() => tick(Date.now()), delay + 10)
    return () => window.clearTimeout(timer)
  }, [clock, at])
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
        if (!claimed.length) return
        try {
          await notifyDevice(t, claimed)
        } catch {
          report('device')
          await releaseAlerts(claimed)
        }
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
  const {
    active,
    next: upcoming,
    today,
    open,
    show,
    prefs,
    dismiss,
    error,
    dates,
    tasks,
    receipts,
  } = useReminders()
  const sameEvent = (a: Reminder, b: Reminder) =>
    a.task || b.task ? a.notice.id === b.notice.id && a.iso === b.iso : a.key === b.key
  const next = upcoming.filter((r) => !active.some((a) => sameEvent(r, a)))
  const [snoozing, pick] = useState('')
  const [confirmAll, confirm] = useState(false)
  const [feedback, inform] = useState<{ text: string; action?: BellAction; undo?: BellUndo }>()
  const [busy, wait] = useState(false)
  const close = () => {
    show(false)
    confirm(false)
    pick('')
    inform(undefined)
  }
  const completed: Reminder[] = []
  if (open) {
    for (const d of dates)
      if (d.completed) completed.push({ ...d, receipt: doneId(d.key), at: 0, offset: 0 })
    for (const task of tasks) {
      const iso = task.doneThrough
      if (!iso) continue
      const receipt = doneId(task.id + '/' + iso)
      if (receipts?.get(receipt)?.completed)
        completed.push({ task, notice: task, iso, receipt, at: 0, offset: 0 })
    }
  }
  async function act(r: Reminder, action: BellAction, prior?: BellUndo) {
    if (busy) return
    wait(true)
    try {
      confirm(false)
      const token = await manageAlert(r, action, prior)
      pick('')
      if (prior || action === 'reopen') inform({ text: t('Reminder restored.', 'ማስታወሻው ተመልሷል።') })
      else
        inform({
          action,
          undo: token,
          text:
            action === 'done'
              ? t('Marked as done.', 'ተጠናቋል።')
              : action === 'dismiss'
                ? t('Alert dismissed.', 'ማሳወቂያው ተዘግቷል።')
                : t('Snoozed until ', 'እስከዚህ ሰዓት ተራዝሟል ') +
                  displayTime(Math.max(Date.now(), r.at) + action * 60000, language),
        })
    } catch {
      inform({
        text: t(
          'Could not update this alert. Reopen the Bell and check your device storage.',
          'ማሳወቂያው አልተቀየረም። ደወሉን እንደገና ይክፈቱና ማከማቻውን ያረጋግጡ።',
        ),
      })
    } finally {
      wait(false)
    }
  }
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
  function row(r: Reminder, current: boolean, done = false) {
    const expanded = snoozing === r.receipt
    const later = current && upcoming.find((a) => sameEvent(r, a))
    const nextOccurrence = r.task && nextDue(r.task, today) !== r.iso
    return (
      <li key={r.receipt}>
        <a href={r.task ? '#planner' : '#notice/' + r.notice.id + '/dates'} onClick={close}>
          <span>
            {done
              ? t('Completed', 'ተጠናቋል')
              : current
                ? dueLabel(r.iso, today, t) + ' · ' + displayTime(r.at, language)
                : (r.snoozed ? t('Snoozed · ', 'ተራዝሟል · ') : '') + displayTime(r.at, language)}
          </span>
          <b>{r.notice.title}</b>
          <small>
            {r.task
              ? r.iso + ' · ' + r.task.time
              : reminderLabel(r, t) +
                ' · ' +
                dateHeading(r.confirmedByUser ? r.sourceIso : r.fact.value, t) +
                (r.clock ? ' · ' + r.clock.time + ' ' + t('local', 'የአካባቢ') : '') +
                ' · ' +
                sourceReference(r.notice, r.fact.page, t)}
          </small>
          {later && (
            <small>
              {t('Next alert', 'ቀጣይ ማሳወቂያ')} · {displayTime(later.at, language)}
            </small>
          )}
        </a>
        <div className="bell-controls">
          {done ? (
            <Button disabled={busy} size="sm" variant="ghost" onClick={() => void act(r, 'reopen')}>
              <Undo2 />
              {t('Reopen', 'ዳግም ክፈት')}
            </Button>
          ) : (
            <>
              {!nextOccurrence && (
                <Button
                  disabled={busy}
                  size="sm"
                  variant="ghost"
                  onClick={() => void act(r, 'done')}
                >
                  <Check />
                  {t('Mark as done', 'አጠናቅቅ')}
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                aria-expanded={expanded}
                disabled={busy}
                onClick={() => pick(expanded ? '' : r.receipt)}
              >
                <AlarmClock />
                {t('Snooze', 'አራዝም')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void act(r, 'dismiss')}
              >
                <X />
                {t('Dismiss', 'ዝጋ')}
              </Button>
            </>
          )}
        </div>
        {expanded && !done && (
          <div className="bell-delay" role="group" aria-label={t('Snooze duration', 'የማራዘሚያ ጊዜ')}>
            <small>
              {current
                ? t('Remind me again in', 'ከዚህ ቆይታ በኋላ አስታውሰኝ')
                : t('Delay this alert by', 'ማሳወቂያውን አራዝም')}
            </small>
            {[10, 30, 60].map((n) => (
              <Button
                disabled={busy}
                key={n}
                size="sm"
                variant="outline"
                onClick={() => void act(r, n)}
              >
                {n === 60 ? t('1 hour', '1 ሰዓት') : n + t(' min', ' ደቂቃ')}
              </Button>
            ))}
          </div>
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
      {feedback && (
        <div role="status" className="bell-feedback">
          {feedback.text}
          {feedback.undo && feedback.action && (
            <Button
              disabled={busy}
              variant="link"
              size="sm"
              onClick={() => void act(feedback.undo!.event, feedback.action!, feedback.undo)}
            >
              <Undo2 />
              {t('Undo', 'ቀልብስ')}
            </Button>
          )}
        </div>
      )}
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
      {!!completed.length && (
        <details className="bell-completed">
          <summary>
            {t('Completed', 'ተጠናቋል')} ({completed.length})
          </summary>
          <ul className="reminder-list">{completed.map((r) => row(r, false, true))}</ul>
        </details>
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
        {active.length > 1 &&
          (!confirmAll ? (
            <Button disabled={busy} variant="ghost" size="sm" onClick={() => confirm(true)}>
              {t('Dismiss all', 'ሁሉንም ዝጋ')}
            </Button>
          ) : (
            <div className="bell-delay">
              <small>
                {t(
                  'Dismiss every current alert? Future alerts will stay scheduled.',
                  'የአሁኑን ማሳወቂያዎች በሙሉ ይዝጉ? ቀጣዮቹ እንደተመደቡ ይቆያሉ።',
                )}
              </small>
              <Button size="sm" variant="outline" onClick={() => confirm(false)}>
                {t('Cancel', 'ተው')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  confirm(false)
                  inform(undefined)
                  await dismiss(active)
                }}
              >
                {t('Dismiss current alerts', 'የአሁኑን ማሳወቂያዎች ዝጋ')}
              </Button>
            </div>
          ))}
      </div>
    </Dialog>
  )
}
