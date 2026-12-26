'use client'
import { useState } from 'react'
import { Bell, CalendarPlus } from 'lucide-react'
import { deadlinesFor, type AlertRule, type Deadline } from '@/lib/reminders'
import { changeDeadlineAlert } from '@/lib/database'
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
    const data = reminderCalendar(
      [d],
      { ...prefs, enabled: true },
      Date.now(),
      location.origin,
      t,
      withTitle,
    )
    downloadCalendar(data, 'NoticeLens-' + d.iso + '.ics')
  }
  if (!list.length)
    return (
      <p className="subtle mt-3">
        {t(
          'Reminders and calendar export need a confirmed upcoming deadline. Check missing years, conflicting dates and the original wording.',
          'ለማስታወሻና ለቀን መቁጠሪያ የተረጋገጠ መጪ ቀነ ገደብ ያስፈልጋል። ዓመቱን፣ የሚጋጩ ቀኖችንና ዋናውን ሰነድ ያረጋግጡ።',
        )}
      </p>
    )
  const label = (d: Deadline) =>
    d.rule?.enabled ? t('Edit reminder', 'ማስታወሻ ያርትዑ') : t('Add reminder', 'ማስታወሻ ያክሉ')
  return (
    <section className="notice-alerts">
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
      {list.map((d) => {
        const current = d.rule || prefs
        const date = new Date(d.iso + 'T12:00:00').toLocaleDateString(
          language === 'am' ? 'am-ET-u-ca-gregory' : 'en-GB',
          { dateStyle: 'long' },
        )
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
              {prefs.enabled && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={saving}
                  onClick={() => choose({ key: d.key })}
                >
                  {label(d)}
                </Button>
              )}
              {saved && current.enabled && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => choose({ key: d.key, remove: true })}
                >
                  {t('Remove reminder', 'ማስታወሻ ያስወግዱ')}
                </Button>
              )}
              <Button
                size="sm"
                variant="link"
                onClick={() =>
                  exportDate(prefs.enabled ? d : { ...d, rule: { ...prefs, enabled: false } })
                }
              >
                <CalendarPlus />
                {t('Export deadline (.ics)', 'ቀነ ገደብ ያውርዱ (.ics)')}
              </Button>
            </div>
          </div>
        )
      })}
      <label className="title-consent">
        <input type="checkbox" checked={withTitle} onChange={(e) => include(e.target.checked)} />
        {t('Include title in calendar file', 'በቀን መቁጠሪያ ፋይል ውስጥ ርዕሱን ያካትቱ')}
      </label>
      <ReminderSettingsLink />
      <Dialog
        open={!!item}
        onClose={close}
        close={t('Close', 'ዝጋ')}
        title={selected?.remove ? t('Remove reminder?', 'ማስታወሻ ይወገድ?') : item ? label(item) : ''}
        description={
          (item?.iso || '') +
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
