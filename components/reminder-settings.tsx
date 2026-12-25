'use client'

import { useState } from 'react'
import { Bell, CalendarPlus, Check, Plus, Send, X } from 'lucide-react'
import { useReminders } from './reminders'
import { BackgroundAlerts } from './background-alerts'
import { useLanguage } from './common'
import { Button } from './ui/button'
import { notificationPermission, notifyDevice } from '@/lib/device-alerts'
import { reminderCalendar } from '@/lib/reminder-calendar'

function ScheduleForm() {
  const { t } = useLanguage()
  const { prefs, save } = useReminders()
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
        if (custom) {
          addCustom()
          return
        }
        if (!days.length || !time) return
        save({ ...prefs, days, time })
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
        <label className="field">
          {t('Local time', 'በመሣሪያዎ ሰዓት')}
          <input
            type="time"
            value={time}
            required
            onChange={(e) => {
              setTime(e.target.value)
              setIssue('')
            }}
          />
        </label>
        <div>
          <label className="field" htmlFor="lead-days">
            {t('Custom days before', 'ስንት ቀናት በፊት')}
          </label>
          <div className="custom-days">
            <input
              id="lead-days"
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
      {(issue || !days.length) && (
        <p role="alert">
          {issue ||
            t(
              'Select at least one day or turn reminders off.',
              'ቢያንስ አንድ ቀን ይምረጡ ወይም ማስታወሻዎችን ያጥፉ።',
            )}
        </p>
      )}
      {dirty && (
        <div className="buttons">
          <Button type="submit" disabled={!days.length || !time || !!custom}>
            {t('Save schedule', 'መርሐ ግብሩን ያስቀምጡ')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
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
  const [feedback, inform] = useState('')
  const enabled = prefs.browser && permission === 'granted'
  async function enable() {
    wait(true)
    inform('')
    try {
      const result =
        notificationPermission() === 'granted' ? 'granted' : await Notification.requestPermission()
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
        {feedback ||
          (error === 'device' &&
            t('A device alert failed. Try a test.', 'ማሳወቂያ አልተላከም። ሙከራ ያድርጉ።'))}
      </p>
    </div>
  )
}

export function ReminderSettings() {
  const { t, language } = useLanguage()
  const { prefs, save, next, dates, error } = useReminders()
  const [calendarInfo, report] = useState('')
  const first = next[0]
  function download() {
    const ics = reminderCalendar(dates, prefs, Date.now(), location.origin, t)
    if (!ics) {
      report(t('No future reminders to export.', 'መጪ ማስታወሻ የለም።'))
      return
    }
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'NoticeLens-reminders.ics'
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 60000)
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
          'This switch controls all alerts. The schedule below applies to saved notices. Planner tasks have their own times. Reopen the app to catch up offline.',
          'ይህ ማብሪያ ሁሉንም ማሳወቂያዎች ይቆጣጠራል። የታችኛው መርሐግብር ለማስታወቂያዎች ነው። የዕቅድ ተግባራት የራሳቸው ሰዓት አላቸው።',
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
              ? t('Next reminder · ', 'ቀጣይ ማስታወሻ · ') +
                new Date(first.at).toLocaleString(
                  language === 'am' ? 'am-ET-u-ca-gregory' : 'en-GB',
                  { dateStyle: 'medium', timeStyle: 'short' },
                )
              : t('No upcoming reminders scheduled.', 'መጪ ማስታወሻ አልተያዘም።')}
          </p>
          <DeviceControls />
          <BackgroundAlerts />
          <div className="reminder-option">
            <h3>{t('Calendar alerts · offline', 'የቀን መቁጠሪያ ማሳወቂያዎች · ያለ በይነመረብ')}</h3>
            <p>
              {t(
                'Import notice deadlines into your calendar for offline alerts. Export personal tasks from Planner. The file contains dates and links, with no document titles or text. Check your calendar’s alarm settings and replace imported events after changes.',
                'መጪ ማስታወሻዎችን ወደ ቀን መቁጠሪያዎ በማስገባት ያለ በይነመረብ ማሳወቂያ ያግኙ። ፋይሉ ቀኖችና አገናኞችን ብቻ ይይዛል። ማንቂያውን ያረጋግጡ። ለውጥ ሲያደርጉ እንደገና ያስገቡ።',
              )}
            </p>
            <Button variant="outline" disabled={!first} onClick={download}>
              <CalendarPlus />
              {t('Download calendar reminders', 'የቀን መቁጠሪያ ማስታወሻዎች ያውርዱ')}
            </Button>
            <p role="status">{calendarInfo}</p>
          </div>
        </>
      )}
    </section>
  )
}
