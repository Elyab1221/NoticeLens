'use client'
import { sourceStatus } from '@/lib/evidence'
import { sourceReference } from '@/lib/types'
import { dateHeading, validGregorianDay } from '@/lib/calendar-dates'
import { useState } from 'react'
import { NoticeTimeline } from './timeline'
import { ClockField } from './clock-field'
import { reminderLabel } from '@/lib/timeline'
import { validTime } from '@/lib/event-time'
import { CalendarPlus } from 'lucide-react'
import {
  eventRule,
  datesForNotice,
  reviewChoice,
  selectedDate,
  type DateSelection,
  type DeadlineChoice,
  type AlertRule,
  type Deadline,
} from '@/lib/reminders'
import { changeDeadlineAlert, confirmDeadline } from '@/lib/database'
import { downloadCalendar, reminderCalendar } from '@/lib/reminder-calendar'
import type { Fact, Notice } from '@/lib/types'
import type { SaveNotice } from '@/lib/opportunity'
import { useReminders, ReminderSettingsLink } from './reminders'
import { ScheduleForm } from './reminder-settings'
import { useLanguage } from './common'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'

export function NoticeAlerts({
  notice,
  select,
  go,
  saved,
  update,
  saving,
}: {
  notice: Notice
  select: (fact: Fact) => void
  go: (tab: string) => void
  saved: boolean
  update: SaveNotice
  saving: boolean
}) {
  const { t, language } = useLanguage()
  const { today, prefs, receipts } = useReminders()
  const [selected, choose] = useState<{ key: string; remove?: boolean }>()
  const [issue, fail] = useState(false)
  const [pending, busy] = useState(false)
  const [withTitle, include] = useState(false)
  const list = datesForNotice(notice, today, saved ? receipts : undefined)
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
    const data = reminderCalendar([d], prefs, Date.now(), location.origin, t, withTitle, receipts)
    downloadCalendar(data, 'NoticeLens-' + d.iso + '.ics')
  }
  const label = (d: Deadline) =>
    d.rule?.enabled ? t('Edit reminder', 'ማስታወሻ ያርትዑ') : t('Add reminder', 'ማስታወሻ ያክሉ')
  function actions(d: Deadline) {
    const current = eventRule(d, prefs)
    const date =
      language === 'am'
        ? dateHeading(d.iso, t)
        : new Date(d.iso + 'T12:00:00').toLocaleDateString('en-GB', { dateStyle: 'long' })
    return (
      <div
        className={d.role === 'deadline' ? 'notice-alert-row' : 'event-alert-row'}
        key={d.key}
        role="group"
        aria-label={reminderLabel(d, t) + ' · ' + date}
      >
        <strong>
          {date}
          {d.clock &&
            ' · ' +
              d.clock.time +
              ' · ' +
              (d.clock.zone
                ? t('Device time', 'የመሣሪያ ሰዓት')
                : d.confirmedByUser
                  ? t('Confirmed time', 'የተረጋገጠ ሰዓት')
                  : t('Local time assumed', 'የአካባቢ ሰዓት ተብሎ ተወስዷል'))}
        </strong>
        {!d.clock && (
          <small className="subtle">
            {t(
              'No time stated. Alerts use your configured time.',
              'ሰዓት አልተገለጸም። የመረጡት የማስታወሻ ሰዓት ይሠራል።',
            )}
          </small>
        )}
        <p className="subtle" role="status">
          {!saved
            ? t(
                'Save this notice to receive alerts on this device.',
                'ማሳወቂያ ለማግኘት ይህን ማስታወቂያ ያስቀምጡ።',
              )
            : d.completed
              ? t('Completed · Open the Bell to undo', 'ተጠናቋል። ለመቀልበስ ደወሉን ይክፈቱ')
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
            disabled={saving || d.completed}
            onClick={() => choose({ key: d.key })}
          >
            {label(d)}
          </Button>
          {saved && !d.completed && current.enabled && (
            <Button size="sm" variant="ghost" onClick={() => choose({ key: d.key, remove: true })}>
              {t('Remove reminder', 'ማስታወሻ ያስወግዱ')}
            </Button>
          )}
          <Button size="sm" variant="link" onClick={() => exportDate(d)}>
            <CalendarPlus />
            {d.role !== 'deadline'
              ? t('Export event (.ics)', 'ዝግጅት ያውርዱ (.ics)')
              : t('Export deadline (.ics)', 'ቀነ ገደብ ያውርዱ (.ics)')}
          </Button>
        </div>
      </div>
    )
  }
  function renderActions(fact: Fact) {
    const d = list.find((date) => date.fact === fact)
    const choice = reviewChoice(fact, notice)
    const accepted = choice && saved ? selectedDate(choice, receipts?.get(choice.id)) : undefined
    const canReview =
      choice &&
      (accepted ||
        !choice.iso ||
        choice.iso >= today ||
        (choice.equivalent && choice.equivalent >= today))
    if (!canReview && !d) return null
    return (
      <div className="date-actions">
        {choice && canReview && (
          <CalendarReview key={choice.id} {...{ choice, accepted, saved, saving, update }} />
        )}
        {d && actions(d)}
      </div>
    )
  }
  return (
    <section className="notice-alerts" tabIndex={-1} id="notice-alerts">
      {!prefs.enabled && (
        <p>
          {t(
            'All alerts are paused in Settings. Calendar files will contain dates only.',
            'ማሳወቂያዎች በቅንብሮች ውስጥ ቆመዋል። ፋይሉ ቀኖችን ብቻ ይይዛል።',
          )}
        </p>
      )}
      <div className="calendar-tools">
        {!!list.length && (
          <label className="title-consent">
            <input
              type="checkbox"
              checked={withTitle}
              onChange={(e) => include(e.target.checked)}
            />
            {t('Include title in calendar file', 'በቀን መቁጠሪያ ፋይል ውስጥ ርዕሱን ያካትቱ')}
          </label>
        )}
        <ReminderSettingsLink />
      </div>
      <NoticeTimeline {...{ notice, select, go, renderActions }} />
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
                'Stop alerts for this date on this device. Your notice and other reminders will stay. Remove previously imported events in your calendar.',
                'ለዚህ ቀነ ገደብ ማሳወቂያ ይቆማል። ሰነዱና ሌሎች ማስታወሻዎች ይቀራሉ። የወረዱትን ክስተቶች ከቀን መቁጠሪያዎ ያስወግዱ።',
              )
            : saved
              ? t('Choose your alert schedule.', 'የማሳወቂያ ጊዜ ይምረጡ።')
              : t(
                  'Save offline first. Then choose a schedule for this date.',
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
                value={eventRule(item.rule?.enabled ? item : { ...item, rule: undefined }, prefs)}
                sourceTime={item.clock?.time}
                onSave={save}
                disabled={pending}
                onCancel={close}
              />
              {item.rule && item.role === 'deadline' && (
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
  accepted?: DateSelection
  saved: boolean
  saving: boolean
  update: SaveNotice
}) {
  const { t } = useLanguage()
  const { today } = useReminders()
  const [dialog, show] = useState<{ mode: 'choose' | 'undo'; prior?: DateSelection }>()
  const [custom, changeCustom] = useState('')
  const [time, changeTime] = useState('')
  const needsTime = choice.needsTime && !validTime(time)
  const [pending, busy] = useState(false)
  const [failed, fail] = useState(false)
  const undo = dialog?.mode === 'undo'
  const heading =
    dialog?.prior || (!dialog && accepted)
      ? t('Change date', 'ቀን ይቀይሩ')
      : choice.review
        ? t('Verify date', 'ቀን ያረጋግጡ')
        : t('Confirm deadline', 'ቀነ ገደብ ያረጋግጡ')
  const undoLabel = t('Undo date choice', 'የቀን ምርጫ ቀልብስ')
  const { notice, fact, iso, equivalent, ethiopian } = choice
  const valid = validGregorianDay(custom) && custom >= today
  const disabled = pending || saving
  const open = (mode: 'choose' | 'undo') => {
    changeCustom('')
    changeTime(accepted?.time || '')
    fail(false)
    show({ mode, prior: accepted })
  }
  async function commit(selection?: DateSelection) {
    if (disabled || !dialog) return
    busy(true)
    fail(false)
    try {
      if (!saved) {
        if (!(await update(notice, true))) fail(true)
        return
      }
      if (!selection && !undo) return
      if (selection && choice.needsTime) selection.time = time
      await confirmDeadline(choice, selection, dialog.prior)
      show(undefined)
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
          ? t('Date chosen for reminders on this device', 'በዚህ መሣሪያ ለማስታወሻ የተመረጠ ቀን') +
            ' · ' +
            dateHeading(accepted.iso, t)
          : choice.review
            ? t('Check the source before scheduling', 'ከማስታወሻው በፊት ምንጩን ያረጋግጡ')
            : t('Check both calendars', 'ሁለቱንም ቀን አቆጣጠሮች ያረጋግጡ')}
      </strong>
      {!accepted && !choice.review && (
        <p>
          {t(
            'These dates could not be matched. Choose a date before scheduling this reminder.',
            'ቀኖቹ አልተዛመዱም። ማስታወሻ ከማዘጋጀትዎ በፊት ቀን ይምረጡ።',
          )}
        </p>
      )}
      <div className="buttons">
        <Button size="sm" variant="outline" disabled={disabled} onClick={() => open('choose')}>
          {heading}
        </Button>
        {accepted && (
          <Button size="sm" variant="ghost" disabled={disabled} onClick={() => open('undo')}>
            {undoLabel}
          </Button>
        )}
      </div>
      <Dialog
        open={!!dialog}
        title={undo ? undoLabel : heading}
        close={t('Close', 'ዝጋ')}
        onClose={() => {
          if (!pending) show(undefined)
        }}
        description={
          !saved
            ? t(
                'Save this notice offline first. You can then confirm the date for this device.',
                'መጀመሪያ ሰነዱን በመሣሪያዎ ያስቀምጡ። ከዚያ ቀኑን ማረጋገጥ ይችላሉ።',
              )
            : undo
              ? t(
                  'This stops reminders and future exports for this date. Remove earlier imports in your calendar.',
                  'የዚህ ቀን ማስታወሻና ማውረድ ይቆማል። ቀድመው የጨመሩትን ከቀን መቁጠሪያዎ ያስወግዱ።',
                )
              : t(
                  'Check with the issuer. Your choice only affects reminders and calendar files on this device. The notice stays unchanged.',
                  'ከአውጪው ጋር ያረጋግጡ። ምርጫዎ በዚህ መሣሪያ ላይ ለማስታወሻዎችና ለቀን መቁጠሪያ ፋይሎች ብቻ ነው። ዋናው ሰነድ አይቀየርም።',
                )
        }
      >
        <div className="date-source">
          <small>
            {sourceReference(notice, fact.page, t)} · {sourceStatus(fact, notice, t)}
          </small>
          <blockquote lang={notice.language}>{fact.quote}</blockquote>
        </div>
        {dialog?.prior && (
          <p>
            {t('Current reminder date', 'የአሁኑ ማስታወሻ ቀን')} · {dateHeading(dialog.prior.iso, t)}
          </p>
        )}
        {saved && !undo && (
          <div className="date-options">
            {choice.needsTime && (
              <>
                <p>
                  {t(
                    'The time or zone is unclear. Confirm the event time with the issuer, then enter it for this device.',
                    'ሰዓቱ ወይም የሰዓት ክልሉ ግልጽ አይደለም። ከአውጪው ጋር ያረጋግጡና የአካባቢ ሰዓት ያስገቡ።',
                  )}
                </p>
                <ClockField
                  label={t('Verified local time', 'የተረጋገጠ የአካባቢ ሰዓት')}
                  value={time}
                  onChange={changeTime}
                />
              </>
            )}
            {iso && (
              <Button
                variant="outline"
                disabled={disabled || needsTime || iso < today}
                onClick={() => commit({ source: 'gregorian', iso })}
              >
                <span>
                  {t('Use Gregorian date', 'የጎርጎርዮስ ቀን ተጠቀም')} ·{' '}
                  <time dateTime={iso}>{dateHeading(iso, t)}</time>
                </span>
              </Button>
            )}
            {equivalent && equivalent !== iso ? (
              <Button
                variant="outline"
                disabled={disabled || needsTime || equivalent < today}
                onClick={() => commit({ source: 'ethiopian', iso: equivalent })}
              >
                <span>
                  {t('Use Ethiopian equivalent', 'የኢትዮጵያ ቀን አቻውን ይጠቀሙ')} ·{' '}
                  <time dateTime={equivalent}>{dateHeading(equivalent, t)}</time>
                </span>
              </Button>
            ) : (
              ethiopian &&
              !equivalent && (
                <small>
                  {t(
                    'The Ethiopian date could not be converted reliably.',
                    'የኢትዮጵያ ቀኑን በትክክል መቀየር አልተቻለም።',
                  )}
                </small>
              )
            )}
            {equivalent && (
              <small>
                {ethiopian} → {dateHeading(equivalent, t)}
              </small>
            )}
            <label className="field">
              {t('Custom Gregorian date', 'የግል የጎርጎርዮስ ቀን')}
              <input
                type="date"
                min={today}
                max="2300-12-31"
                value={custom}
                disabled={disabled}
                aria-invalid={!!custom && !valid}
                onChange={(e) => changeCustom(e.target.value)}
              />
            </label>
            {custom && !valid && (
              <small role="alert">
                {t(
                  'Choose a valid date from today through 2300.',
                  'ከዛሬ ጀምሮ እስከ 2300 ያለ ትክክለኛ ቀን ይምረጡ።',
                )}
              </small>
            )}
            <Button
              variant="outline"
              disabled={!valid || needsTime || disabled}
              onClick={() => commit({ source: 'custom', iso: custom })}
            >
              {t('Use custom date', 'የግል ቀን ይጠቀሙ')}
            </Button>
          </div>
        )}
        <div className="buttons">
          <Button variant="ghost" onClick={() => show(undefined)} disabled={pending}>
            {t('Cancel', 'ተው')}
          </Button>
          {(!saved || undo) && (
            <Button
              disabled={disabled}
              variant={undo ? 'destructive' : 'default'}
              onClick={() => commit()}
            >
              {undo ? undoLabel : t('Save offline', 'ያስቀምጡ')}
            </Button>
          )}
        </div>
        {failed && (
          <p role="alert">
            {t(
              'Could not save this date. Reopen the notice and try again.',
              'ቀኑን ማስቀመጥ አልተቻለም። ሰነዱን ከፍተው ዳግም ይሞክሩ።',
            )}
          </p>
        )}
      </Dialog>
    </div>
  )
}
