'use client'

import { useId, useState } from 'react'
import { ClockField } from './clock-field'
import { displayTime, validTime } from '@/lib/event-time'
import { Bell, CalendarPlus, Check, Plus, Send, X } from 'lucide-react'
import { useReminders } from './reminders'
import { BackgroundAlerts } from './background-alerts'
import { useLanguage } from './common'
import { Button } from './ui/button'
import { notificationPermission, notifyDevice, requestDevicePermission } from '@/lib/device-alerts'
import { downloadCalendar, reminderCalendar } from '@/lib/reminder-calendar'
import type { AlertRule } from '@/lib/reminders'

export function ScheduleForm({
  value,
  sourceTime,
  onSave,
  onCancel,
  disabled = false,
}: {
  value?: AlertRule
  sourceTime?: string
  onSave?: (r: AlertRule) => void
  onCancel?: () => void
  disabled?: boolean
} = {}) {
  const { t } = useLanguage()
  const { prefs: global, save } = useReminders()
  const prefs = value || global
  const leadId = useId()
  const [custom, setCustom] = useState('')
  const [days, setDays] = useState(prefs.days)
  const [time, setTime] = useState(prefs.time)
  const [issue, setIssue] = useState('')
  const presets = [7, 3, 1, 0]
  const choices = [...new Set([...days, ...presets])].sort((a, b) => b - a)
  const toggle = (day: number) => {
    setDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => b - a),
    )
    setIssue('')
  }
  function addCustom() {
    const n = Number(custom)
    if (!/^\d{1,3}$/.test(custom) || n < 1 || n > 365) {
      setIssue(t('Choose a whole number from 1 to 365.', 'ከ1 እስከ 365 ያለ ሙሉ ቁጥር ያስገቡ።'))
      return
    }
    if (!days.includes(n)) toggle(n)
    setCustom('')
    setIssue('')
  }
  const dirty = time !== prefs.time || days.join() !== prefs.days.join()
  return (
    <form
      className="schedule-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (disabled) return
        if (!validTime(time))
          return setIssue(t('Enter a time from 00:00 to 23:59.', 'ከ00:00 እስከ 23:59 ያለ ሰዓት ያስገቡ።'))
        if (custom && (!/^\d{1,3}$/.test(custom) || +custom < 1 || +custom > 365))
          return addCustom()
        const offsets = custom ? [...new Set([...days, +custom])].sort((a, b) => b - a) : days
        if (!offsets.length) return
        if (onSave)
          onSave({ days: offsets, time, enabled: true, followSource: sourceTime === time })
        else save({ ...global, days: offsets, time })
      }}
    >
      <fieldset>
        <legend>{t('Remind me', 'ያስታውሱኝ')}</legend>
        <div className="reminder-choices">
          {choices.map((d) => {
            const active = days.includes(d)
            const Icon = !presets.includes(d) ? X : active ? Check : Plus
            return (
              <button type="button" key={d} aria-pressed={active} onClick={() => toggle(d)}>
                <Icon aria-hidden="true" />
                {d === 0
                  ? t('On the day', 'በዕለቱ')
                  : d === 1
                    ? t('1 day before', 'ከ1 ቀን በፊት')
                    : t(d + ' days before', 'ከ' + d + ' ቀናት በፊት')}
              </button>
            )
          })}
        </div>
      </fieldset>
      <div className="schedule-fields">
        <ClockField
          label={t('Local time', 'የአካባቢ ሰዓት')}
          value={time}
          onChange={(v) => {
            setTime(v)
            setIssue('')
          }}
          disabled={disabled}
        />
        <div>
          <label className="field" htmlFor={leadId}>
            {t('Custom days before', 'ስንት ቀናት በፊት')}
          </label>
          <div className="custom-days">
            <input
              id={leadId}
              type="text"
              inputMode="numeric"
              maxLength={3}
              placeholder="1–365"
              value={custom}
              onChange={(e) => {
                setCustom(e.target.value)
                setIssue('')
              }}
            />
            <Button type="button" variant="outline" onClick={addCustom}>
              <Plus />
              {t('Add', 'ጨምር')}
            </Button>
          </div>
        </div>
      </div>
      {sourceTime && (
        <small className="subtle">
          {t('Event time on this device', 'በዚህ መሣሪያ የዝግጅቱ ሰዓት')} · {sourceTime}.{' '}
          {t('Changing the alert keeps the event time intact.', 'ማስታወሻውን መቀየር የዝግጅቱን ሰዓት አይቀይርም።')}
        </small>
      )}
      {(issue || (!days.length && !custom)) && (
        <p role="alert">
          {issue ||
            t(
              'Select at least one day or turn reminders off.',
              'ቢያንስ አንድ ቀን ይምረጡ ወይም ማስታወሻዎችን ያጥፉ።',
            )}
        </p>
      )}
      {(dirty || onSave || !!custom) && (
        <div className="buttons">
          <Button
            type="submit"
            disabled={disabled || (!days.length && !custom) || !validTime(time)}
          >
            {onSave ? t('Save reminder', 'ማስታወሻውን ያስቀምጡ') : t('Save schedule', 'መርሐ ግብሩን ያስቀምጡ')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              if (onCancel) return onCancel()
              setDays(prefs.days)
              setTime(prefs.time)
              setCustom('')
              setIssue('')
            }}
          >
            {t('Cancel', 'ተው')}
          </Button>
        </div>
      )}
    </form>
  )
}

function DeviceControls() {
  const { t } = useLanguage()
  const { prefs, save, permission, setPermission, error } = useReminders()
  const [busy, wait] = useState(false)
  const [notice, report] = useState<{ message: string; forPermission: typeof permission }>()
  const inform = (message: string) => report({ message, forPermission: permission })
  const feedback = notice?.forPermission === permission ? notice.message : ''
  const enabled = prefs.browser && permission === 'granted'
  async function enable() {
    wait(true)
    inform('')
    try {
      const result = await requestDevicePermission()
      setPermission(result)
      if (result === 'granted') save({ ...prefs, browser: true })
      else if (result === 'default')
        inform(
          t(
            'Permission was skipped. You’ll still see in-app reminders.',
            'ፈቃድ አልተሰጠም። በመተግበሪያው ውስጥ ማስታወሻ ይታያል።',
          ),
        )
    } catch {
      inform(t('This browser could not turn on notifications.', 'ይህ አሳሽ ማሳወቂያዎችን ማብራት አልቻለም።'))
    } finally {
      wait(false)
    }
  }
  async function test() {
    wait(true)
    try {
      await notifyDevice(t)
      inform(
        t(
          'Test sent to your browser. Check your device’s notification settings if it doesn’t appear.',
          'ሙከራው ወደ አሳሽዎ ተልኳል። ካልታየ የመሣሪያዎን ማሳወቂያ ቅንብር ያረጋግጡ።',
        ),
      )
    } catch {
      setPermission(notificationPermission())
      inform(
        t(
          'Test failed. Check site permissions and try again.',
          'ሙከራው አልተሳካም። ፈቃዱን ያረጋግጡና ዳግም ይሞክሩ።',
        ),
      )
    } finally {
      wait(false)
    }
  }
  return (
    <div className="reminder-option">
      <h3>{t('Device notifications', 'የመሣሪያ ማሳወቂያዎች')}</h3>
      <p>
        {permission === 'unsupported'
          ? t(
              'Device alerts are unavailable here. Try installing NoticeLens on your home screen or use a calendar below.',
              'እዚህ የመሣሪያ ማሳወቂያ አይገኝም። NoticeLens በመነሻ ገጽዎ ላይ ይጫኑ ወይም ቀን መቁጠሪያ ይጠቀሙ።',
            )
          : permission === 'denied'
            ? t(
                'Notifications are blocked. Allow them in your browser’s site settings. In-app reminders still work.',
                'ማሳወቂያዎች ታግደዋል። በአሳሽዎ የጣቢያ ቅንብሮች ውስጥ ይፍቀዱ። የመተግበሪያው ማስታወሻዎች ይሰራሉ።',
              )
            : t(
                'Show a private alert while NoticeLens is running. Titles and document text stay hidden.',
                'መተግበሪያው ሲሰራ ማሳወቂያ ይታያል። የሰነዱ ርዕስና ጽሑፍ አይታዩም።',
              )}
      </p>
      {permission !== 'unsupported' && permission !== 'denied' && (
        <div className="buttons">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              enabled ? (save({ ...prefs, browser: false }), inform('')) : void enable()
            }
          >
            <Bell />
            {enabled
              ? t('Turn off device alerts', 'የመሣሪያ ማሳወቂያን አጥፋ')
              : t('Enable device alerts', 'የመሣሪያ ማሳወቂያን አብራ')}
          </Button>
          {enabled && (
            <Button variant="ghost" disabled={busy} onClick={test}>
              <Send />
              {t('Send test', 'ሙከራ ላክ')}
            </Button>
          )}
        </div>
      )}
      <p role="status">
        {(permission === 'default' &&
          busy &&
          t('Choose Allow or Block in your browser.', 'በአሳሽዎ ፍቀድ ወይም አግድ ይምረጡ።')) ||
          feedback ||
          (error === 'device' &&
            t('A device alert failed. Try a test.', 'ማሳወቂያ አልተላከም። ሙከራ ያድርጉ።'))}
      </p>
    </div>
  )
}

export function ReminderSettings() {
  const { t, language } = useLanguage()
  const { prefs, save, next, dates, error, receipts } = useReminders()
  const [calendarInfo, report] = useState('')
  const first = next[0]
  const [titles, include] = useState(false)
  function download() {
    const ics = reminderCalendar(dates, prefs, Date.now(), location.origin, t, titles, receipts)
    if (!ics) {
      report(t('No future reminders to export.', 'መጪ ማስታወሻ የለም።'))
      return
    }
    downloadCalendar(ics, 'NoticeLens-reminders.ics')
    report(
      t(
        'Open the .ics file in your calendar and check that alerts are enabled.',
        'የ.ics ፋይሉን በቀን መቁጠሪያዎ ይክፈቱና ማሳወቂያዎችን ያረጋግጡ።',
      ),
    )
  }
  const title = t('Deadline reminders', 'የቀነ ገደብ ማስታወሻዎች')
  return (
    <section className="reminder-settings" aria-labelledby="reminders">
      <div className="reminder-title">
        <h2 id="reminders" tabIndex={-1}>
          {title}
        </h2>
        <button
          type="button"
          className="reminder-switch"
          aria-label={title}
          role="switch"
          aria-checked={prefs.enabled}
          onClick={() => save({ ...prefs, enabled: !prefs.enabled })}
        >
          <span aria-hidden="true">{prefs.enabled ? t('On', 'በርቷል') : t('Off', 'ጠፍቷል')}</span>
          <i />
        </button>
      </div>
      <p>
        {t(
          'This switch controls all alerts. Saved notices use the stated time when available, otherwise the time below. Planner tasks have their own times. Reopen the app to catch up offline.',
          'ይህ ማብሪያ ሁሉንም ማሳወቂያዎች ይቆጣጠራል። የታችኛው መርሐግብር ለማስታወቂያዎች ነው። የዕቅድ ተግባራት የራሳቸው ሰዓት አላቸው። ከመስመር ውጭ እያሉ ያመለጡዎትን ማስታወሻዎች ለማየት መተግበሪያውን እንደገና ይክፈቱ።',
        )}
      </p>
      {error === 'storage' && (
        <p role="alert">
          {t(
            'Storage is blocked. Changes only apply to this session.',
            'ማከማቻው ታግዷል። ለውጦች ለዚህ ጊዜ ብቻ ናቸው።',
          )}
        </p>
      )}
      {prefs.enabled && (
        <>
          <ScheduleForm key={prefs.days.join() + prefs.time} />
          <p className="schedule-note" role="status">
            <Bell />
            {first
              ? t('Next reminder · ', 'ቀጣይ ማስታወሻ · ') + displayTime(first.at, language)
              : t('No upcoming reminders scheduled.', 'መጪ ማስታወሻ አልተያዘም።')}
          </p>
          <DeviceControls />
        </>
      )}
      <BackgroundAlerts />
      <div className="reminder-option">
        <h3>{t('Calendar alerts · offline', 'የቀን መቁጠሪያ ማሳወቂያዎች · ያለ በይነመረብ')}</h3>
        <p>
          {t(
            'One event per deadline or scheduled notice event. Alerts follow your device schedule. Removed reminders export without alerts. Export personal tasks in Planner. Replace earlier imports after changes.',
            'ለእያንዳንዱ ቀነ ገደብ አንድ ክስተት ይዘጋጃል። ማሳወቂያዎች የመሣሪያዎን መርሐ ግብር ይከተላሉ። የተወገዱ ማስታወሻዎች ያለ ማንቂያ ይላካሉ። የግል ዕቅዶችን ከዕቅድ ያውርዱ። ለውጥ ሲኖር የቀድሞውን ይተኩ።',
          )}
        </p>
        {!prefs.enabled && (
          <p>
            {t(
              'Alerts are paused. This file contains dates without alarms.',
              'ማሳወቂያዎች ቆመዋል። ፋይሉ ቀኖችን ያለ ማንቂያ ይይዛል።',
            )}
          </p>
        )}
        {dates.length ? (
          <label className="title-consent">
            <input type="checkbox" checked={titles} onChange={(e) => include(e.target.checked)} />
            {t('Include notice titles in the calendar file', 'የማስታወቂያ ርዕሶችን በቀን መቁጠሪያው ፋይል ያካትቱ')}
          </label>
        ) : (
          <p>
            {t(
              'No confirmed upcoming notice deadlines. Check the original dates in your saved notices.',
              'የተረጋገጠ መጪ ቀነ ገደብ የለም። የተቀመጡ ማስታወቂያዎችን ቀኖች ያረጋግጡ።',
            )}
          </p>
        )}
        <Button variant="outline" disabled={!dates.length} onClick={download}>
          <CalendarPlus />
          {t('Download calendar reminders', 'የቀን መቁጠሪያ ማስታወሻዎች ያውርዱ')}
        </Button>
        <p role="status">{calendarInfo}</p>
      </div>
    </section>
  )
}
