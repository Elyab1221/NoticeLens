'use client'
import { dateHeading } from '@/lib/calendar-dates'
import { useState } from 'react'
import { Bell, CalendarPlus } from 'lucide-react'
import {
  deadlinesFor,
  deadlineChoice,
  type DeadlineChoice,
  type AlertRule,
  type Deadline,
} from '@/lib/reminders'
import { changeDeadlineAlert, confirmDeadline } from '@/lib/database'
import { downloadCalendar, reminderCalendar } from '@/lib/reminder-calendar'
import type { Notice } from '@/lib/types'
import type { SaveNotice } from '@/lib/opportunity'
import { useReminders, ReminderSettingsLink } from './reminders'
import { ScheduleForm } from './reminder-settings'
import { useLanguage } from './common'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'

export function NoticeAlerts({
  notice,
  saved,
  update,
  saving,
}: {
  notice: Notice
  saved: boolean
  update: SaveNotice
  saving: boolean
}) {
  const { t, language } = useLanguage()
  const { dates, today, prefs } = useReminders()
  const [selected, choose] = useState<{ key: string; remove?: boolean }>()
  const [issue, fail] = useState(false)
  const [pending, busy] = useState(false)
  const [withTitle, include] = useState(false)
  const list = saved
    ? dates.filter((d) => d.notice.id === notice.id)
    : deadlinesFor([notice], today)
  const choices = notice.facts.flatMap((f) => {
    const choice = deadlineChoice(f, notice)
    return choice &&
      choice.iso >= today &&
      !list.some((d) => d.iso === choice.iso && !d.confirmedByUser)
      ? [choice]
      : []
  })
  const item = list.find((d) => d.key === selected?.key)
  const close = () => {
    if (!pending) {
      choose(undefined)
      fail(false)
    }
  }
  async function save(rule?: AlertRule) {
    if (!item || pending) return
    busy(true)
    fail(false)
    try {
      await changeDeadlineAlert(item, rule)
      choose(undefined)
    } catch {
      fail(true)
    } finally {
      busy(false)
    }
  }
  const exportDate = (d: Deadline) => {
    const data = reminderCalendar([d], prefs, Date.now(), location.origin, t, withTitle)
    downloadCalendar(data, 'NoticeLens-' + d.iso + '.ics')
  }
  if (!list.length && !choices.length)
    return (
      <p id="notice-alerts" tabIndex={-1} className="subtle mt-3">
        {t(
          'Reminders and calendar export need a confirmed upcoming deadline. Check missing years, conflicting dates and the original wording.',
          'ለማስታወሻና ለቀን መቁጠሪያ የተረጋገጠ መጪ ቀነ ገደብ ያስፈልጋል። ዓመቱን፣ የሚጋጩ ቀኖችንና ዋናውን ሰነድ ያረጋግጡ።',
        )}
      </p>
    )
  const label = (d: Deadline) =>
    d.rule?.enabled ? t('Edit reminder', 'ማስታወሻ ያርትዑ') : t('Add reminder', 'ማስታወሻ ያክሉ')
  return (
    <section className="notice-alerts" tabIndex={-1} id="notice-alerts">
      <h3>
        <Bell />
        {t('Deadline reminders', 'የቀነ ገደብ ማስታወሻዎች')}
      </h3>
      {!prefs.enabled && (
        <p>
          {t(
            'All alerts are paused in Settings. Calendar files will contain dates only.',
            'ማሳወቂያዎች በቅንብሮች ውስጥ ቆመዋል። ፋይሉ ቀኖችን ብቻ ይይዛል።',
          )}
        </p>
      )}
      {choices.map((choice) => (
        <CalendarReview
          key={choice.id}
          {...{ choice, saved, saving, update }}
          accepted={list.some(
            (d) => d.confirmedByUser && d.fact.quote === choice.fact.quote && d.iso === choice.iso,
          )}
        />
      ))}
      {list.map((d) => {
        const current = d.rule || prefs
        const date =
          language === 'am'
            ? dateHeading(d.iso, t)
            : new Date(d.iso + 'T12:00:00').toLocaleDateString('en-GB', { dateStyle: 'long' })
        return (
          <div className="notice-alert-row" key={d.key} role="group" aria-label={date}>
            <strong>{date}</strong>
            <p className="subtle" role="status">
              {!saved
                ? t(
                    'Save this notice to receive alerts on this device.',
                    'ማሳወቂያ ለማግኘት ይህን ማስታወቂያ ያስቀምጡ።',
                  )
                : !current.enabled
                  ? t('Reminder off', 'ማስታወሻ ጠፍቷል')
                  : (d.rule
                      ? t('Custom schedule', 'የግል መርሐ ግብር')
                      : t('Using Settings', 'የቅንብሮች መርሐ ግብር')) +
                    ' · ' +
                    current.days
                      .map((day) =>
                        day === 0
                          ? t('On the day', 'በዕለቱ')
                          : t(day + 'd before', 'ከ' + day + ' ቀን በፊት'),
                      )
                      .join(', ') +
                    ' · ' +
                    current.time}
            </p>
            <div className="buttons">
              <Button
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() => choose({ key: d.key })}
              >
                {label(d)}
              </Button>
              {saved && current.enabled && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => choose({ key: d.key, remove: true })}
                >
                  {t('Remove reminder', 'ማስታወሻ ያስወግዱ')}
                </Button>
              )}
              <Button size="sm" variant="link" onClick={() => exportDate(d)}>
                <CalendarPlus />
                {t('Export deadline (.ics)', 'ቀነ ገደብ ያውርዱ (.ics)')}
              </Button>
            </div>
          </div>
        )
      })}
      {!!list.length && (
        <label className="title-consent">
          <input type="checkbox" checked={withTitle} onChange={(e) => include(e.target.checked)} />
          {t('Include title in calendar file', 'በቀን መቁጠሪያ ፋይል ውስጥ ርዕሱን ያካትቱ')}
        </label>
      )}
      <ReminderSettingsLink />
      <Dialog
        open={!!item}
        onClose={close}
        close={t('Close', 'ዝጋ')}
        title={selected?.remove ? t('Remove reminder?', 'ማስታወሻ ይወገድ?') : item ? label(item) : ''}
        description={
          dateHeading(item?.iso || '', t) +
          ' · ' +
          (selected?.remove
            ? t(
                'Stop alerts for this deadline on this device. Your notice and other reminders will stay. Remove previously imported events in your calendar.',
                'ለዚህ ቀነ ገደብ ማሳወቂያ ይቆማል። ሰነዱና ሌሎች ማስታወሻዎች ይቀራሉ። የወረዱትን ክስተቶች ከቀን መቁጠሪያዎ ያስወግዱ።',
              )
            : saved
              ? t(
                  'This schedule replaces the default alerts for this deadline on this device.',
                  'ይህ መርሐ ግብር በዚህ መሣሪያ ለዚህ ቀነ ገደብ ነባሪውን ይተካል።',
                )
              : t(
                  'Save offline first. The schedule in Settings applies until you customize it.',
                  'በመጀመሪያ ሰነዱን ያስቀምጡ። እስኪቀይሩት ድረስ የቅንብሮች መርሐ ግብር ይሠራል።',
                ))
        }
      >
        {item &&
          (!saved ? (
            <div className="buttons">
              <Button
                disabled={saving}
                onClick={async () => {
                  if (!(await update(notice, true))) fail(true)
                }}
              >
                {t('Save offline', 'ያስቀምጡ')}
              </Button>
              <Button variant="ghost" onClick={close}>
                {t('Cancel', 'ተው')}
              </Button>
            </div>
          ) : selected?.remove ? (
            <div className="buttons">
              <Button
                variant="destructive"
                disabled={pending}
                onClick={() => save({ enabled: false, days: prefs.days, time: prefs.time })}
              >
                {t('Remove reminder', 'ማስታወሻ ያስወግዱ')}
              </Button>
              <Button variant="ghost" onClick={close}>
                {t('Cancel', 'ተው')}
              </Button>
            </div>
          ) : (
            <>
              <ScheduleForm
                key={item.key}
                value={item.rule?.enabled ? item.rule : prefs}
                onSave={save}
                disabled={pending}
                onCancel={close}
              />
              {item.rule && (
                <Button variant="link" disabled={pending} onClick={() => save()}>
                  {t('Use schedule from Settings', 'የቅንብሮችን መርሐ ግብር ይጠቀሙ')}
                </Button>
              )}
            </>
          ))}
        {issue && (
          <p role="alert">
            {t(
              'Could not save. Reopen this notice and check available device storage.',
              'ማስቀመጥ አልተቻለም። ሰነዱን እንደገና ይክፈቱና የማከማቻ ቦታዎን ያረጋግጡ።',
            )}
          </p>
        )}
      </Dialog>
    </section>
  )
}

function CalendarReview({
  choice,
  accepted,
  saved,
  saving,
  update,
}: {
  choice: DeadlineChoice
  accepted: boolean
  saved: boolean
  saving: boolean
  update: SaveNotice
}) {
  const { t } = useLanguage()
  const [open, show] = useState(false)
  const [pending, busy] = useState(false)
  const [failed, fail] = useState(false)
  const heading = accepted
    ? t('Undo date choice', 'የቀን ምርጫ ቀልብስ')
    : t('Confirm deadline', 'ቀነ ገደብ ያረጋግጡ')
  async function commit() {
    if (pending || saving) return
    busy(true)
    fail(false)
    try {
      if (!saved) {
        if (!(await update(choice.notice, true))) fail(true)
        return
      }
      await confirmDeadline(choice, !accepted)
      show(false)
    } catch {
      fail(true)
    } finally {
      busy(false)
    }
  }
  return (
    <div className="calendar-review">
      <strong>
        {accepted
          ? t('Date chosen for reminders on this device', 'በዚህ መሣሪያ ለማስታወሻ የተመረጠ ቀን')
          : t('Check both calendars', 'ሁለቱንም ቀን አቆጣጠሮች ያረጋግጡ')}
      </strong>
      <p lang={choice.notice.language}>{choice.fact.quote}</p>
      {!accepted && (
        <p>
          {t(
            'These dates could not be matched. No reminder will be created until you confirm the Gregorian date.',
            'ቀኖቹ አልተዛመዱም። የጎርጎርዮስ ቀኑን እስኪያረጋግጡ ድረስ ማስታወሻ አይዘጋጅም።',
          )}
        </p>
      )}
      <Button
        size="sm"
        variant="outline"
        disabled={saving}
        onClick={() => {
          fail(false)
          show(true)
        }}
      >
        {heading}
      </Button>
      <Dialog
        open={open}
        title={heading}
        close={t('Close', 'ዝጋ')}
        onClose={() => {
          if (!pending) show(false)
        }}
        description={
          !saved
            ? t(
                'Save this notice offline first. You can then confirm the date for this device.',
                'መጀመሪያ ሰነዱን በመሣሪያዎ ያስቀምጡ። ከዚያ ቀኑን ማረጋገጥ ይችላሉ።',
              )
            : accepted
              ? t(
                  'This stops reminders and future exports for this date. Remove earlier imports in your calendar.',
                  'የዚህ ቀን ማስታወሻና ማውረድ ይቆማል። ቀድመው የጨመሩትን ከቀን መቁጠሪያዎ ያስወግዱ።',
                )
              : t(
                  'Confirm with the issuer first. This choice applies only to reminders and calendar files on this device. It leaves the original notice unchanged.',
                  'መጀመሪያ ከአውጪው ጋር ያረጋግጡ። ምርጫዎ በዚህ መሣሪያ ላይ ለማስታወሻዎችና ለቀን መቁጠሪያ ፋይሎች ብቻ ነው። ዋናው ሰነድ አይቀየርም።',
                )
        }
      >
        <p lang={choice.notice.language}>{choice.fact.quote}</p>
        <div className="buttons">
          <Button variant="outline" onClick={() => show(false)} disabled={pending}>
            {t('Cancel', 'ተው')}
          </Button>
          <Button
            onClick={commit}
            disabled={pending || saving}
            variant={accepted ? 'destructive' : 'default'}
          >
            {!saved
              ? t('Save offline', 'ያስቀምጡ')
              : accepted
                ? heading
                : t('Use Gregorian date', 'የጎርጎርዮስ ቀን ተጠቀም') + ' · ' + dateHeading(choice.iso, t)}
          </Button>
        </div>
        {failed && (
          <p role="alert">
            {t(
              'Could not save this date. Reopen the notice and try again.',
              'ቀኑን ማስቀመጥ አልተቻለም። ሰነዱን እንደገና ከፍተው ይሞክሩ።',
            )}
          </p>
        )}
      </Dialog>
    </div>
  )
}
