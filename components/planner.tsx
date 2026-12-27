'use client'
import { ClockField } from './clock-field'
import { displayTime, validTime } from '@/lib/event-time'
import { PlannerTimeline } from './timeline'
import type { Notice } from '@/lib/types'
import { useEffect, useState, useRef } from 'react'
import {
  AlarmClock,
  ArrowRight,
  CalendarPlus,
  Check,
  CheckCircle2,
  Circle,
  FileImage,
  Pencil,
  Repeat2,
  Trash2,
  X,
  CalendarDays,
} from 'lucide-react'
import {
  parseDraft,
  alertChoices,
  frequencyName,
  frequencies,
  maxLead,
  nextDue,
  alertAt,
  type Task,
  type TaskFields,
  type Frequency,
} from '@/lib/planner'
import { byDay, calendarLabel, readDates } from '@/lib/calendar-dates'
import { DuplicateTask, writeTask, setting } from '@/lib/database'
import { extractWithLimits } from '@/lib/extract'
import { reminderTime, reminderPreferences } from '@/lib/reminders'
import { taskCalendar, downloadCalendar } from '@/lib/reminder-calendar'
import type { T } from '@/lib/types'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { useLanguage, ErrorState } from './common'
import { useReminders, ReminderSettingsLink } from './reminders'

const initial: TaskFields = { title: '', date: '', time: '09:00', repeat: 'once', lead: 60 }
type Share = { text: string; file?: File }
async function claim(token: string) {
  const worker = navigator.serviceWorker?.controller
  if (!worker || token === 'invalid') throw Error()
  const channel = new MessageChannel()
  return new Promise<Share>((resolve, reject) => {
    const timer = setTimeout(() => {
      channel.port1.close()
      reject(Error())
    }, 6000)
    channel.port1.onmessage = (e) => {
      clearTimeout(timer)
      channel.port1.close()
      if (e.data) resolve(e.data)
      else reject(Error())
    }
    worker.postMessage({ type: 'nl:claim-share', token }, [channel.port2])
  })
}

// Keep the draft in the app, so changing sections during OCR won't lose the result.
export function usePlannerDraft(route: string, t: T) {
  const [fields, setFields] = useState(initial)
  const [editing, edit] = useState<Task>()
  const [source, setSource] = useState('')
  const [review, tip] = useState<ReturnType<typeof parseDraft>>()
  const hint = review?.options
    ? t(
        'Multiple dates found. Choose one or enter a date and time below.',
        'ብዙ ቀናት ተገኝተዋል። አንዱን ይምረጡ ወይም ቀንና ሰዓት ከታች ያስገቡ።',
      )
    : review
      ? [
          t(
            'Check the draft against the message. Relative dates use today. Missing years use the next date.',
            'ረቂቅ ነው። ዝርዝሩን ከመልዕክቱ ጋር ያረጋግጡ።',
          ),
          review.dateSource && calendarLabel(readDates(review.dateSource)[0]?.status, t, true),
          !review.date &&
            t('Choose a date. No single clear date was found.', 'ግልጽ ቀን አልተገኘም። ቀን ይምረጡ።'),
          review.reviewTime &&
            t(
              'The time or time zone needs review. Enter the local time below.',
              'ሰዓቱን ወይም የሰዓት ክልሉን ያረጋግጡ። የአካባቢ ሰዓት ያስገቡ።',
            ),
          review.convertedTime &&
            t(
              'The date and time have been converted to your device time.',
              'ቀኑና ሰዓቱ ወደ መሣሪያዎ ሰዓት ተቀይረዋል።',
            ),
          !review.reviewTime &&
            !review.time &&
            t(
              'No time stated. The suggested time comes from Settings.',
              'ሰዓት አልተገለጸም። የተጠቆመው ሰዓት ከቅንብሮች ነው።',
            ),
        ]
          .filter(Boolean)
          .join(' ')
      : ''
  const [error, fail] = useState('')
  const [status, progress] = useState('')
  const [dirty, change] = useState(false)
  const [incoming, offer] = useState<Share>()
  const controller = useRef<AbortController | null>(null)
  const claimed = useRef('')
  const [message, report] = useState('')
  function clear() {
    controller.current?.abort()
    controller.current = null
    setSource('')
    setFields(initial)
    edit(undefined)
    tip(undefined)
    fail('')
    progress('')
    change(false)
    report('')
  }
  function update(patch: Partial<TaskFields>) {
    setFields((prev) => ({ ...prev, ...patch }))
    change(true)
    fail('')
    report('')
  }
  function suggest(text: string) {
    const draft = parseDraft(text)
    const lead = draft.repeat === 'yearly' ? 10080 : draft.repeat === 'monthly' ? 1440 : 60
    update({
      title: draft.title,
      date: draft.date,
      repeat: draft.repeat,
      dateSource: draft.dateSource,
      time:
        draft.options || draft.reviewTime
          ? ''
          : draft.time || reminderPreferences(setting('reminders')).time,
      lead,
    })
    tip(draft)
  }
  async function scan(file: File, caption = '') {
    controller.current?.abort()
    const job = new AbortController()
    controller.current = job
    progress(t('Reading on this device…', 'በመሣሪያዎ ላይ በማንበብ ላይ…'))
    fail('')
    report('')
    tip(undefined)
    change(true)
    try {
      const pages = await extractWithLimits(
        file,
        (stage, i, total, percent) => {
          if (controller.current !== job) return
          if (stage === 'engine' || stage === 'languages') {
            progress(
              t(
                'Preparing the scan reader. The first download may take a few minutes.',
                'የምስል አንባቢውን በማዘጋጀት ላይ። የመጀመሪያው ማውረድ ጥቂት ደቂቃዎች ሊወስድ ይችላል።',
              ),
            )
            return
          }
          progress(
            t('Reading', 'በማንበብ ላይ') +
              ' ' +
              i +
              '/' +
              total +
              (percent === undefined ? '' : ' · ' + percent + '%'),
          )
        },
        job,
      )
      if (controller.current !== job) return
      const text = [caption, ...pages.map((p) => p.text)].filter(Boolean).join('\n')
      if (text.length > 12000) throw Error('length')
      setSource(text)
      suggest(text)
    } catch (e) {
      if (controller.current === job)
        fail(
          e instanceof Error && e.message === 'length'
            ? t('Use a shorter excerpt or crop the image.', 'አጭር ጽሑፍ ወይም ምስል ይጠቀሙ።')
            : t(
                'Could not read this file. Try a clear JPG, PNG or PDF up to 12 MB. The first scan needs a connection. You can also type the details.',
                'ፋይሉ አልተነበበም። እስከ 12 ሜባ JPG፣ PNG ወይም PDF ይሞክሩ። ለመጀመሪያ ጊዜ በይነመረብ ያስፈልጋል።',
              ),
        )
    } finally {
      if (controller.current === job) {
        controller.current = null
        progress('')
      }
    }
  }
  function receive(data: Share) {
    clear()
    offer(undefined)
    setSource(data.text)
    if (data.file) void scan(data.file, data.text)
    else suggest(data.text)
  }
  useEffect(() => {
    if (!route.startsWith('planner/share/')) return
    const token = route.split('/')[2]
    if (claimed.current === token) return
    claimed.current = token
    claim(token)
      .then((data) => offer(data))
      .catch(() =>
        fail(
          t(
            'Could not open this share. Paste the message or choose one image or PDF instead.',
            'የተጋራው አልተከፈተም። መልዕክቱን ይለጥፉ ወይም አንድ ምስል ይምረጡ።',
          ),
        ),
      )
    if (location.hash === '#' + route) location.replace('#planner')
  }, [route])
  useEffect(() => {
    if (incoming && !dirty) receive(incoming)
  }, [incoming, dirty])
  useEffect(() => () => controller.current?.abort(), [])
  return {
    fields,
    update,
    editing,
    edit,
    source,
    setSource,
    hint,
    options: review?.options,
    error,
    fail,
    status,
    scan,
    suggest,
    clear,
    dirty,
    change,
    message,
    report,
    incoming,
    offer,
    receive,
    cancelScan: () => {
      controller.current?.abort()
      controller.current = null
      progress('')
    },
  }
}

export function Planner({
  draft: d,
  items,
}: {
  draft: ReturnType<typeof usePlannerDraft>
  items: Notice[]
}) {
  const { t, language } = useLanguage()
  const { prefs, tasks, today, taskStorage } = useReminders()
  const download = (task: Task, date: string) =>
    downloadCalendar(
      taskCalendar(task, date, Date.now(), prefs.enabled),
      'NoticeLens-' + date + '.ics',
    )
  const [removing, remove] = useState<Task>()
  const [busy, setBusy] = useState(false)
  const [replacement, replace] = useState<Task>()
  const [undo, setUndo] = useState<Task>()
  const [issue, setIssue] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const title = useRef<HTMLInputElement>(null)
  const f = d.fields
  const calendarSources = f.dateSource ? readDates(f.dateSource) : []
  const list = tasks
    .map((task) => ({ task, iso: nextDue(task, today) }))
    .sort((a, b) => byDay(a, b) || a.task.time.localeCompare(b.task.time))
  const locale = language === 'am' ? 'am-ET-u-ca-gregory' : 'en-GB'
  const fmt = (date: string) =>
    new Date(date + 'T12:00').toLocaleDateString(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  function startEdit(task: Task) {
    replace(undefined)
    d.clear()
    d.edit(task)
    d.update({
      dateSource: task.dateSource,
      title: task.title,
      date: task.date,
      time: task.time,
      repeat: task.repeat,
      lead: task.lead,
    })
    title.current?.focus()
  }
  async function persist(task: Task, action: 'save' | 'delete' | 'complete') {
    setBusy(true)
    setIssue('')
    try {
      await writeTask(task, action)
      setUndo(undefined)
      if (action === 'save' || (action === 'delete' && d.editing?.id === task.id)) d.clear()
      if (action === 'save') d.report(t('Reminder saved on this device.', 'ማስታወሻው በመሣሪያው ተቀምጧል።'))
      if (action === 'delete') remove(undefined)
      return true
    } catch (err) {
      remove(undefined)
      if (err instanceof DuplicateTask) {
        d.fail(
          t(
            'This task already exists at that date and time. Edit it in My tasks.',
            'ይህ ተግባር በዚህ ቀንና ሰዓት ተቀምጧል። በተግባሮቼ ውስጥ ያርትዑት።',
          ),
        )
        return false
      }
      setIssue(
        t('Could not save this change. Check your browser storage.', 'ለውጡ አልተቀመጠም። ማከማቻዎን ይፈትሹ።'),
      )
      return false
    } finally {
      setBusy(false)
    }
  }
  const now = Date.now()
  const candidate: Task = {
    ...f,
    id: d.editing?.id || 'preview',
    title: f.title.trim(),
    updated: now,
    doneThrough:
      d.editing?.date === f.date && d.editing.repeat === f.repeat
        ? d.editing.doneThrough
        : undefined,
  }
  const first = f.date ? nextDue(candidate, today) : ''
  const early = first && validTime(f.time) && f.lead ? alertAt(first, f.time, f.lead) : null
  function submit(exportOnly: boolean) {
    if (!candidate.title) return d.fail(t('Enter a title.', 'ርዕስ ያስገቡ።'))
    if (!first || !validTime(f.time) || reminderTime(first, 0, f.time) <= Date.now()) {
      return d.fail(t('Choose a future due date and time.', 'ወደፊት ያለ ቀንና ሰዓት ይምረጡ።'))
    }
    const task = { ...candidate, id: d.editing?.id || 'task-' + crypto.randomUUID() }
    if (exportOnly) {
      download(task, first)
      d.report(
        t(
          'Open the .ics file in your calendar to import the event.',
          'ዝግጅቱን ለማስገባት የ.ics ፋይሉን በቀን መቁጠሪያዎ ይክፈቱ።',
        ),
      )
    } else void persist(task, 'save')
  }
  const labels = alertChoices(t)
  return (
    <div className="container-page planner">
      <header className="page-title">
        <h1>{t('Your planner', 'የእርስዎ ዕቅድ')}</h1>
        <p>
          {t(
            'Compare opportunity dates, plan applications and manage personal reminders.',
            'የዕድሎችን ቀናት ያወዳድሩ፣ ማመልከቻዎን ያቅዱ እና የግል ማስታወሻዎችን ያስተዳድሩ።',
          )}
        </p>
        {list.length > 0 && (
          <Button
            type="button"
            variant="link"
            className="plan-jump"
            onClick={() => document.getElementById('my-tasks')?.focus()}
          >
            {t('View my tasks', 'ተግባሮቼን አሳይ')} ({list.length})
          </Button>
        )}
      </header>
      <PlannerTimeline notices={items} />
      {!prefs.enabled && (
        <p className="plan-note">
          {t(
            'Alerts are off. You can still save tasks or export events.',
            'ማሳወቂያዎች ጠፍተዋል። ተግባራትን ማስቀመጥ ይችላሉ።',
          )}{' '}
          <ReminderSettingsLink />
        </p>
      )}
      {(!taskStorage || issue) && (
        <ErrorState>
          {issue ||
            t(
              'Local storage unavailable. Export a calendar file instead.',
              'ማከማቻ የለም። የቀን መቁጠሪያ ፋይል ያውርዱ።',
            )}
        </ErrorState>
      )}
      <div className="planner-layout">
        <div>
          <form
            className="plan-form"
            onSubmit={(e) => {
              e.preventDefault()
              submit((e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'export')
            }}
          >
            <div className="spread">
              <h2>
                {d.editing ? t('Edit reminder', 'ማስታወሻ ያርትዑ') : t('New reminder', 'አዲስ ማስታወሻ')}
              </h2>
              {d.dirty && (
                <Button type="button" size="sm" variant="ghost" onClick={d.clear}>
                  <X />
                  {t('Cancel', 'ተው')}
                </Button>
              )}
            </div>
            {!d.editing && (
              <div
                className="plan-intake"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  if (e.dataTransfer.files[0]) void d.scan(e.dataTransfer.files[0])
                }}
              >
                <label className="field">
                  {t('Paste a message or type a task below', 'መልዕክት ይለጥፉ ወይም ከታች ተግባር ይጻፉ')}
                  <textarea
                    rows={3}
                    maxLength={12000}
                    placeholder={t(
                      'e.g. Internet bill due 15 March 2027 at 6 pm, monthly',
                      'ለምሳሌ የበይነመረብ ክፍያ 2027-03-15 18:00 በየወሩ',
                    )}
                    value={d.source}
                    disabled={!!d.status}
                    onPaste={(e) => {
                      const image = e.clipboardData.files[0]
                      if (image) {
                        e.preventDefault()
                        void d.scan(image)
                      }
                    }}
                    onChange={(e) => {
                      d.setSource(e.target.value)
                      d.change(true)
                      d.report('')
                    }}
                  />
                </label>
                <input
                  ref={file}
                  type="file"
                  hidden
                  accept="image/png,image/jpeg,application/pdf"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void d.scan(f)
                    e.target.value = ''
                  }}
                />
                {d.status ? (
                  <div className="buttons">
                    <span role="status">{d.status}</span>
                    <Button type="button" variant="ghost" onClick={d.cancelScan}>
                      {t('Stop', 'አቁም')}
                    </Button>
                  </div>
                ) : (
                  <div className="buttons">
                    <Button type="button" variant="outline" onClick={() => file.current?.click()}>
                      <FileImage />
                      {t('Photo or screenshot', 'ፎቶ ወይም የማያ ምስል')}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={!d.source.trim()}
                      onClick={() => {
                        d.suggest(d.source)
                        title.current?.focus()
                      }}
                    >
                      {t('Create draft', 'ረቂቅ ፍጠር')}
                      <ArrowRight />
                    </Button>
                  </div>
                )}
                <p className="subtle">
                  {t(
                    'Paste from WhatsApp, Telegram or any chat. On supported devices, install NoticeLens and choose it in Share. Only the fields you save are kept.',
                    'ከWhatsApp፣ Telegram ወይም ከሌላ ውይይት ይለጥፉ። በሚደግፉ መሣሪያዎች NoticeLensን ጭነው ለማጋራት ይምረጡ። ያስቀመጡት መረጃ ብቻ ይቀመጣል።',
                  )}
                </p>
              </div>
            )}
            {f.dateSource && (
              <div className="plan-dates">
                <p>
                  {t('Original date', 'በምንጩ ላይ ያለው ቀን')} · {f.dateSource}
                </p>
                {calendarSources
                  .filter((date) => date.ethiopian)
                  .map((date, i) => (
                    <dl key={i}>
                      {date.gregorian && (
                        <>
                          <dt>{t('Gregorian', 'የጎርጎርዮስ ቀን')}</dt>
                          <dd>{date.gregorian}</dd>
                        </>
                      )}
                      <dt>{t('Ethiopian', 'የኢትዮጵያ ቀን')}</dt>
                      <dd>{date.ethiopian}</dd>
                    </dl>
                  ))}
                {!d.hint && calendarSources[0] && (
                  <p>{calendarLabel(calendarSources[0].status, t)}</p>
                )}
              </div>
            )}
            {d.hint && (
              <p className="plan-note" role="status">
                {d.hint}
              </p>
            )}
            <fieldset disabled={!!d.status || busy}>
              {d.options?.some((o) => o.date && o.date >= today) && (
                <div
                  className="buttons plan-choices"
                  role="group"
                  aria-label={t('Choose a date', 'ቀን ይምረጡ')}
                >
                  {d.options.map(({ date, time, label }, i) => {
                    if (!date || date < today) return null
                    const selected = f.date === date && (!time || f.time === time)
                    return (
                      <Button
                        key={i}
                        type="button"
                        variant={selected ? 'default' : 'outline'}
                        aria-pressed={selected}
                        onClick={() => d.update({ date, time })}
                      >
                        {selected && <Check />}
                        {label}
                        {!/\d{4}/.test(label) && ' · ' + fmt(date)}
                      </Button>
                    )
                  })}
                </div>
              )}
              <label className="field">
                {t('Title', 'ርዕስ')}
                <input
                  ref={title}
                  required
                  maxLength={120}
                  value={f.title}
                  onChange={(e) => d.update({ title: e.target.value })}
                  placeholder={t('What do you need to do?', 'ምን ማድረግ ይፈልጋሉ?')}
                />
              </label>
              <div className="plan-fields">
                <label className="field">
                  {t('Due date', 'ቀነ ገደብ')}
                  <input
                    required
                    type="date"
                    min={d.editing?.date && d.editing.date < today ? d.editing.date : today}
                    max="2299-12-31"
                    value={f.date}
                    onChange={(e) => d.update({ date: e.target.value })}
                  />
                </label>
                <ClockField
                  label={t('Due time', 'ሰዓት')}
                  value={f.time}
                  onChange={(time) => d.update({ time })}
                />
                <label className="field">
                  {t('Repeat', 'ድግግሞሽ')}
                  <select
                    value={f.repeat}
                    onChange={(e) => {
                      const repeat = e.target.value as Frequency
                      d.update({ repeat, lead: f.lead > maxLead[repeat] ? 60 : f.lead })
                    }}
                  >
                    {frequencies.map((r) => (
                      <option key={r} value={r}>
                        {frequencyName(r, t)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  {t('Early alert', 'ቅድመ ማሳወቂያ')}
                  <select
                    value={f.lead}
                    onChange={(e) => d.update({ lead: Number(e.target.value) })}
                  >
                    {labels
                      .filter(([n]) => n <= maxLead[f.repeat])
                      .map(([n, label]) => (
                        <option key={n} value={n}>
                          {label}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
              <p className="subtle">
                {t(
                  'Gregorian dates · Device time · Alerts also fire at the due time.',
                  'ጎርጎርዮሳዊ ቀን · የመሣሪያ ሰዓት · በተወሰነው ሰዓትም ማሳወቂያ ይደርሳል።',
                )}
              </p>
              {early !== null && (
                <p className="plan-preview">
                  <AlarmClock />
                  {early > now
                    ? t('Early alert · ', 'ቅድመ ማሳወቂያ · ') + displayTime(early, language)
                    : t(
                        'Early alert time has passed for this date.',
                        'ለዚህ ቀን የቅድመ ማሳወቂያው ሰዓት አልፏል።',
                      )}
                </p>
              )}
              {d.error && <ErrorState>{d.error}</ErrorState>}
              <div className="buttons">
                <Button disabled={!taskStorage} type="submit" value="save">
                  <Check />
                  {d.editing ? t('Save changes', 'ለውጦችን አስቀምጥ') : t('Save reminder', 'ማስታወሻ አስቀምጥ')}
                </Button>
                <Button variant="outline" type="submit" value="export">
                  <CalendarPlus />
                  {t('Export calendar event', 'ወደ ቀን መቁጠሪያ ላክ')}
                </Button>
              </div>
              <p className="subtle">
                {t(
                  'Calendar files include the title and schedule. Imported events are separate copies.',
                  'የቀን መቁጠሪያ ፋይሎች ርዕሱንና የጊዜ ሰሌዳውን ይይዛሉ። ያስገቡት ቅጂ የተለየ ነው።',
                )}
              </p>
            </fieldset>
            {d.message && (
              <p role="status" className="plan-preview">
                {d.message}
              </p>
            )}
          </form>
        </div>
        <section className="plan-list">
          <h2 id="my-tasks" tabIndex={-1}>
            {t('My tasks', 'ተግባራቶቼ')}
          </h2>
          {undo && tasks.some((v) => v.id === undo.id && v.updated === undo.updated) && (
            <div className="plan-note" role="status">
              {t('Moved to the next date.', 'ወደ ቀጣዩ ቀን ተሸጋግሯል።')}{' '}
              <Button variant="link" onClick={() => void persist(undo, 'complete')}>
                {t('Undo', 'መልስ')}
              </Button>
            </div>
          )}
          {!list.length && (
            <div className="plan-empty">
              <CalendarDays />
              <h3>{t('Nothing planned yet', 'ገና ዕቅድ የለም')}</h3>
              <p>
                {t(
                  'Save a reminder to see its next due date here. For repeating tasks, checking one off moves it to the next date.',
                  'ማስታወሻ ሲያስቀምጡ ቀኑ እዚህ ይታያል። ተደጋጋሚ ተግባር ሲያጠናቅቁ ወደ ቀጣዩ ቀን ይሸጋገራል።',
                )}
              </p>
            </div>
          )}
          {list.map(({ task, iso }) => {
            const done = !iso
            const action = done ? t('Reopen', 'ዳግም ክፈት') : t('Mark complete', 'ጨርስ')
            return (
              <article key={task.id} className="plan-row">
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={busy || task.id === d.editing?.id}
                  title={action}
                  aria-label={action + ' · ' + task.title}
                  onClick={() =>
                    void persist({ ...task, doneThrough: iso || undefined }, 'complete').then(
                      (ok) => {
                        if (ok && task.repeat !== 'once') setUndo(task)
                      },
                    )
                  }
                >
                  {done ? <CheckCircle2 /> : <Circle />}
                </Button>
                <div>
                  <h3>{done ? <s>{task.title}</s> : task.title}</h3>
                  <p className={iso && reminderTime(iso, 0, task.time) < now ? 'late' : ''}>
                    {done ? t('Completed', 'ተጠናቋል') : fmt(iso) + ' · ' + task.time}
                  </p>
                  <small>
                    <Repeat2 />
                    {frequencyName(task.repeat, t)} · {labels.find(([n]) => n === task.lead)?.[1]}
                  </small>
                  <div className="buttons">
                    {!done && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => (d.dirty ? replace(task) : startEdit(task))}
                      >
                        <Pencil />
                        {t('Edit', 'አርትዕ')}
                      </Button>
                    )}
                    {!done && (
                      <Button variant="ghost" size="sm" onClick={() => download(task, iso)}>
                        <CalendarPlus />
                        {t('Calendar', 'ቀን መቁጠሪያ')}
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('Delete ', 'ሰርዝ ') + task.title}
                      title={t('Delete', 'ሰርዝ')}
                      onClick={() => remove(task)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              </article>
            )
          })}
          <ReminderSettingsLink />
          <p className="subtle">
            {t(
              'In-app and device alerts work while NoticeLens is open. For alerts when closed, check Background alerts in Settings or import the calendar file.',
              'NoticeLens ክፍት ሲሆን ያለ በይነመረብም ማሳወቂያ ይሰራል። ሲዘጋ ለማግኘት የዳራ ማሳወቂያን ያብሩ ወይም ፋይሉን ያስገቡ።',
            )}
          </p>
        </section>
      </div>
      <Dialog
        open={!!removing}
        title={t('Delete this reminder?', 'ማስታወሻው ይሰረዝ?')}
        close={t('Close', 'ዝጋ')}
        description={
          (removing?.title || '') +
          t(
            ' and all its future alerts will be removed. Calendar copies must be removed separately.',
            ' እና ቀጣይ ማሳወቂያዎች ይሰረዛሉ። የቀን መቁጠሪያ ቅጂዎችን ለብቻ ይሰርዙ።',
          )
        }
        onClose={() => remove(undefined)}
      >
        <div className="buttons">
          <Button variant="outline" onClick={() => remove(undefined)}>
            {t('Cancel', 'ተው')}
          </Button>
          <Button
            disabled={busy}
            variant="destructive"
            onClick={() => removing && void persist(removing, 'delete')}
          >
            {t('Delete reminder', 'ማስታወሻ ሰርዝ')}
          </Button>
        </div>
      </Dialog>
      <Dialog
        open={!!replacement || (!!d.incoming && d.dirty)}
        title={t('Replace your draft?', 'ረቂቁን ይተኩ?')}
        description={t('Unsaved changes will be lost.', 'ያልተቀመጡ ለውጦች ይጠፋሉ።')}
        close={t('Close', 'ዝጋ')}
        onClose={() => {
          replace(undefined)
          d.offer(undefined)
        }}
      >
        <div className="buttons">
          <Button
            variant="outline"
            onClick={() => {
              replace(undefined)
              d.offer(undefined)
            }}
          >
            {t('Keep draft', 'ረቂቁን አስቀምጥ')}
          </Button>
          <Button
            onClick={() =>
              replacement ? startEdit(replacement) : d.incoming && d.receive(d.incoming)
            }
          >
            {t('Replace draft', 'ረቂቁን ተካ')}
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
