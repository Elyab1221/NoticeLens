import {
  byDay,
  dateMatches,
  orderedDateFacts,
  readingFor,
  validatedDate,
  type DateStatus,
  readDates,
} from './calendar-dates'
import { dateRole, eventType, type DateRole } from './date-role'
import { researchDates } from './research'
import { support } from './evidence'
import { nextDue, type Task } from './planner'
import { isClosingDate, reviewChoice, type Deadline } from './reminders'
import type { Fact, Notice, T } from './types'

export type EventKind = DateRole | 'personal'
export type TimelineEvent = {
  kind: EventKind
  original: string
  title: string
  iso?: string
  calendar?: DateStatus
  notice?: Notice
  done?: boolean
  conflict?: boolean
  review?: boolean
  confirmedByUser?: boolean
  source: 'document' | 'personal' | 'web'
  citation?: { title: string; url: string }
  fact?: Fact
}
// Only the compact overview promotes final submission. Full timelines
// must remain chronological, including non-deadline and review-only dates.
export function overviewDates(n: Notice) {
  return orderedDateFacts(n.facts)
    .map((f) => {
      const role = dateRole(f.quote, f.value)
      const rank = isClosingDate(f, n)
        ? /\bfinal (?:application |submission |registration )?(?:deadline|closing date|cut[- ]?off)\b/i.test(
            f.quote,
          )
          ? 0
          : 1
        : role === 'age' || role === 'published' || role === 'eligibility'
          ? 3
          : 2
      return { f, rank }
    })
    .sort((a, b) => a.rank - b.rank)
    .map((row) => row.f)
}
export function eventLabels(t: T): Record<EventKind, string> {
  return {
    eligibility: t('Eligibility cutoff', 'የብቃት መቁረጫ ቀን'),
    results: t('Results notification', 'የውጤት ማሳወቂያ'),
    age: t('Age cutoff', 'የዕድሜ መቁረጫ ቀን'),
    published: t('Publication date', 'የህትመት ቀን'),
    event: t('Event date', 'የዝግጅት ቀን'),
    opens: t('Opening date', 'መክፈቻ ቀን'),
    deadline: t('Deadline', 'ቀነ ገደብ'),
    exam: t('Examination', 'ፈተና'),
    interview: t('Interview', 'ቃለ መጠይቅ'),
    registration: t('Registration', 'ምዝገባ'),
    submission: t('Document submission', 'ሰነድ ማስገቢያ'),
    orientation: t('Orientation', 'ገለጻ'),
    other: t('Important date', 'አስፈላጊ ቀን'),
    personal: t('Personal deadline', 'የግል ቀነ ገደብ'),
  }
}
export function reminderLabel(date: Deadline, t: T) {
  switch (eventType(date.role, date.fact.quote)) {
    case 'registration-deadline':
      return t('Registration deadline', 'የምዝገባ ቀነ ገደብ')
    case 'documents-deadline':
      return t('Document submission deadline', 'የሰነድ ማስገቢያ ቀነ ገደብ')
    case 'payment-deadline':
      return t('Payment deadline', 'የክፍያ ቀነ ገደብ')
    case 'deadline':
      if (/\b(?:applications?|apply)\b/i.test(date.fact.quote))
        return t('Application deadline', 'የማመልከቻ ቀነ ገደብ')
      break
    case 'workshop':
      return t('Workshop', 'ወርክሾፕ')
    case 'webinar':
      return t('Webinar', 'የመስመር ላይ ውይይት')
    case 'meeting':
      return t('Meeting', 'ስብሰባ')
  }
  return eventLabels(t)[date.role]
}
export function timelineFor(notice: Notice, reminders: Deadline[] = []) {
  const entries: TimelineEvent[] = []
  const seen = new Set<string>()
  for (const fact of notice.facts) {
    const { quote } = fact
    if (
      fact.kind !== 'date' &&
      !(
        fact.kind === 'unclear' &&
        /deadline|due date|opening date|exam|interview|within \d+ days|ቀነ\s*ገደ[ብቡ]|ፈተና|ቃለ መጠይቅ/i.test(
          quote,
        ) &&
        !dateMatches(quote).length
      )
    )
      continue
    if (support(fact, notice) === 'missing') continue
    const reading = fact.kind === 'date' ? readingFor(fact) : undefined
    const original = reading?.original || ''
    const key = [fact.page, quote, original].join('|')
    if (seen.has(key)) continue
    seen.add(key)
    const choice = reminders.find(
      (d) =>
        d.confirmedByUser &&
        d.notice.id === notice.id &&
        d.fact.page === fact.page &&
        d.fact.quote === fact.quote &&
        d.fact.value === fact.value,
    )
    const iso = choice?.sourceIso || reading?.iso
    const closing = isClosingDate(fact, notice) || (!!choice && choice.role === 'deadline')
    const kind = closing ? 'deadline' : dateRole(quote, original)
    entries.push({
      source: 'document',
      kind,
      notice,
      original,
      iso,
      calendar: reading?.status,
      confirmedByUser: !!choice,
      review:
        !!reviewChoice(fact, notice) ||
        !validatedDate(reading) ||
        (kind === 'deadline' && !closing) ||
        support(fact, notice) !== 'direct',
      title: quote,
      fact,
    })
  }
  for (const personal of notice.opportunity?.personal || []) {
    if (personal.due)
      entries.push({
        kind: 'personal',
        original: personal.due,
        title: personal.title,
        done: notice.checked.includes(personal.id),
        iso: personal.due,
        notice,
        source: 'personal',
      })
  }
  for (const { source, quote, original, iso } of researchDates(notice)) {
    entries.push({
      kind: dateRole(quote, original),
      original,
      title: quote,
      iso,
      notice,
      calendar: readDates(quote).find((d) => d.original === original)?.status,
      review: true,
      source: 'web',
      citation: { title: source.title, url: source.url },
    })
  }
  return flagDifferences(entries)
}

// Keep the dashboard, tracker, roadmap and reader aligned with the timeline,
// including differences between an uploaded deadline and a public source.
export function deadlineConflict(n: Notice) {
  return timelineFor(n).some((e) => e.conflict)
}
// A difference is a prompt to compare the sources, never a replacement deadline.
export function flagDifferences(entries: TimelineEvent[]) {
  const closing = entries.filter((e) => e.kind === 'deadline' && e.iso)
  if (new Set(closing.map((e) => e.iso)).size > 1) for (const e of closing) e.conflict = true
  return entries.sort(byDay)
}
export function plannerTimeline(
  items: Notice[],
  tasks: Task[],
  today: string,
  reminders: Deadline[] = [],
) {
  const events = items.flatMap((n) => timelineFor(n, reminders))
  for (const task of tasks) {
    const iso = nextDue(task, today) || task.date
    events.push({
      kind: 'personal',
      source: 'personal',
      title: task.title,
      iso,
      original: iso + ' · ' + task.time,
      done: !!task.doneThrough && task.doneThrough >= iso,
    })
  }
  return events.sort(byDay)
}
export function dateStatus(e: TimelineEvent, today: string, t: T) {
  if (e.done) return t('Completed', 'ተጠናቅቋል')
  const check = t('Check source', 'ምንጩን ያረጋግጡ')
  if (!e.iso) return check
  if (e.iso < today) return t('Past', 'ያለፈ') + (e.review ? ' · ' + check : '')
  if (e.review) return check
  return e.iso === today ? t('Today', 'ዛሬ') : t('Upcoming', 'መጪ')
}
