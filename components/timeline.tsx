'use client'
import { sourceReference } from '@/lib/types'
import { dateHeading, calendarLabel } from '@/lib/calendar-dates'
import { useState, type ReactNode } from 'react'
import { CalendarDays, ChevronRight, ExternalLink } from 'lucide-react'
import {
  dateStatus,
  eventLabels,
  plannerTimeline,
  timelineFor,
  type TimelineEvent,
} from '@/lib/timeline'
import type { Fact, Notice } from '@/lib/types'
import { sourceStatus } from '@/lib/evidence'
import { useLanguage } from './common'
import { useReminders } from './reminders'
import { Button } from './ui/button'

export function NoticeTimeline({
  notice,
  select,
  go,
  renderActions,
}: {
  notice: Notice
  select: (f: Fact) => void
  go: (tab: string) => void
  renderActions?: (fact: Fact) => ReactNode
}) {
  const { dates } = useReminders()
  return (
    <Timeline
      items={timelineFor(notice, dates)}
      select={select}
      go={go}
      renderActions={renderActions}
    />
  )
}
export function PlannerTimeline({ notices }: { notices: Notice[] }) {
  const { t } = useLanguage()
  const { tasks, today, dates } = useReminders()
  const [more, expand] = useState(false)
  const [filter, setFilter] = useState('all')
  const all = plannerTimeline(notices, tasks, today, dates)
  const filtered = all.filter(
    (e) =>
      filter === 'all' || e.source === filter || (filter === 'review' && (e.conflict || e.review)),
  )
  return (
    <section className="timeline-panel">
      <div className="timeline-head">
        <h2>{t('Opportunity timeline', 'የዕድሎች የጊዜ ሰሌዳ')}</h2>
        {!!all.length && (
          <label className="field">
            <span className="sr-only">{t('Filter timeline', 'የጊዜ ሰሌዳ ማጣሪያ')}</span>
            <select
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value)
                expand(false)
              }}
            >
              <option value="all">{t('All dates', 'ሁሉም ቀናት')}</option>
              <option value="document">{t('Uploaded notices', 'የተጫኑ ሰነዶች')}</option>
              <option value="web">{t('Web research', 'የበይነመረብ ፍለጋ')}</option>
              <option value="personal">{t('Personal', 'የግል')}</option>
              <option value="review">{t('Needs review', 'ያረጋግጡ')}</option>
            </select>
          </label>
        )}
      </div>
      {filtered.length ? (
        <Timeline items={more ? filtered : filtered.slice(0, 5)} />
      ) : (
        <p className="subtle">
          {all.length
            ? t('No dates match this filter.', 'ተዛማጅ ቀናት የሉም።')
            : t(
                'Save a notice with dates or add a personal deadline to see it here.',
                'ቀን ያለው ማስታወቂያ ያስቀምጡ ወይም የግል ቀነ ገደብ ያክሉ።',
              )}
        </p>
      )}
      {filtered.length > 5 && (
        <Button variant="link" aria-expanded={more} onClick={() => expand(!more)}>
          {more
            ? t('Show less', 'አሳንስ')
            : t('Show all dates', 'ሁሉንም ቀናት አሳይ') + ' (' + filtered.length + ')'}
        </Button>
      )}
    </section>
  )
}
function Timeline({
  items,
  select,
  go,
  renderActions,
}: {
  items: TimelineEvent[]
  select?: (f: Fact) => void
  go?: (s: string) => void
  renderActions?: (fact: Fact) => ReactNode
}) {
  const { t } = useLanguage()
  const { today } = useReminders()
  const labels = eventLabels(t)
  const conflict = items.some((e) => e.conflict)
  const dated = items.filter((e) => e.iso)
  const undated = items.filter((e) => !e.iso)
  return (
    <>
      {conflict && (
        <p className="caution">
          {t(
            'Different deadlines found. Check which round and requirement each date applies to with the provider.',
            'የተለያዩ ቀነ ገደቦች ተገኝተዋል። እያንዳንዱ ቀን ለየትኛው ዙርና መስፈርት እንደሚሆን ከተቋሙ ያረጋግጡ።',
          )}
        </p>
      )}
      {!items.length ? (
        <p className="subtle mt-3">
          {t(
            'No dates found. Check the original before making plans.',
            'ቀን አልተገኘም። ከማቀድዎ በፊት ዋናውን ሰነድ ያረጋግጡ።',
          )}
        </p>
      ) : (
        [dated, undated].map(
          (group, index) =>
            group.length > 0 && (
              <div key={index}>
                {index === 1 && <h3 className="mt-4">{t('Needs confirmation', 'ማረጋገጫ ያስፈልጋል')}</h3>}
                <ol className="timeline">
                  {group.map((e, i) => {
                    const { fact, notice, citation } = e
                    const source =
                      e.source === 'web'
                        ? t('Web research', 'የበይነመረብ ፍለጋ')
                        : e.source === 'personal'
                          ? t('Personal', 'የግል')
                          : t('Notice', 'ማስታወቂያ')
                    const body = (
                      <>
                        <span className="fact-main">
                          <b>
                            <CalendarDays />
                            {dateHeading(e.original, t) || t('Date unspecified', 'ቀን አልተገለጸም')}
                          </b>
                          <span className="timeline-label">
                            {labels[e.kind]} · {dateStatus(e, today, t)}
                            {!!calendarLabel(e.calendar, t) && (
                              <strong> · {calendarLabel(e.calendar, t)}</strong>
                            )}
                            {e.conflict && <strong> · {t('Possible conflict', 'ሊጋጭ ይችላል')}</strong>}
                          </span>
                          {e.confirmedByUser && e.iso && (
                            <strong>
                              {t('Reminder date', 'የማስታወሻ ቀን')} · {dateHeading(e.iso, t)}
                            </strong>
                          )}
                          <span>{e.title}</span>
                          {!select && notice && <strong>{notice.title}</strong>}
                          <span className="meta">
                            {source}
                            {fact &&
                              notice &&
                              ' · ' +
                                sourceReference(notice, fact.page, t) +
                                ' · ' +
                                sourceStatus(fact, notice, t)}
                            {citation && ' · ' + citation.title}
                          </span>
                        </span>
                        {citation ? <ExternalLink /> : <ChevronRight />}
                      </>
                    )
                    const style = 'fact date'
                    return (
                      <li key={i}>
                        {citation ? (
                          <a
                            className={style}
                            href={citation.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {body}
                          </a>
                        ) : select && fact ? (
                          <button className={style} onClick={() => select(fact)}>
                            {body}
                          </button>
                        ) : go ? (
                          <button className={style} onClick={() => go('tasks')}>
                            {body}
                          </button>
                        ) : notice ? (
                          <a
                            className={style}
                            href={
                              '#notice/' +
                              notice.id +
                              (fact ? '/dates/' + notice.facts.indexOf(fact) : '/tasks')
                            }
                          >
                            {body}
                          </a>
                        ) : (
                          <button
                            className={style}
                            onClick={() => document.getElementById('my-tasks')?.focus()}
                          >
                            {body}
                          </button>
                        )}
                        {fact && renderActions?.(fact)}
                      </li>
                    )
                  })}
                </ol>
              </div>
            ),
        )
      )}
    </>
  )
}
