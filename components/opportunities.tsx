'use client'
import { dateHeading } from '@/lib/calendar-dates'
import { dateLocale, categoryName } from '@/lib/types'
import { deadlineConflict } from '@/lib/timeline'
import { useState } from 'react'
import { ArrowUpRight, CalendarDays, GraduationCap, Search } from 'lucide-react'
import { assessment } from '@/lib/eligibility'
import {
  applicationDates,
  institutionOf,
  progress,
  stageLabels,
  stages,
  summaryCounts,
  withPlan,
  type SaveNotice,
  type Stage,
} from '@/lib/opportunity'
import type { Notice } from '@/lib/types'
import { EmptyState, Saved, useLanguage } from './common'
import { Button } from './ui/button'
import { ProgressLine } from './roadmap'

export function OpportunitySummary({ items, due }: { items: Notice[]; due: number }) {
  const { t } = useLanguage()
  if (!items.length) return null
  const counts = summaryCounts(items)
  return (
    <section className="opportunity-summary">
      <div className="section-top">
        <h2>
          <GraduationCap />
          {t('My opportunities', 'የትምህርት ዕድሎቼ')}
        </h2>
        <a href="#opportunities">
          {t('Track progress', 'ሂደቱን ይከታተሉ')}
          <ArrowUpRight />
        </a>
      </div>
      <dl>
        {[
          [t('Saved opportunities', 'የተቀመጡ ዕድሎች'), counts.total],
          [t('Applications in progress', 'በሂደት ላይ ያሉ'), counts.inProgress],
          [t('Upcoming deadlines', 'መጪ ቀነ ገደቦች'), due],
          [t('Tasks remaining', 'ቀሪ ተግባራት'), counts.remaining],
        ].map(([label, count]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{count}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function StatusPicker({
  notice,
  update,
  disabled,
}: {
  notice: Notice
  update: SaveNotice
  disabled: boolean
}) {
  const { t } = useLanguage()
  const labels = stageLabels(t)
  return (
    <label className="field stage-select">
      {t('Application status', 'የማመልከቻው ሁኔታ')}
      <select
        value={notice.opportunity?.stage || 'saved'}
        disabled={disabled}
        onChange={(e) => void update(withPlan(notice, { stage: e.target.value as Stage }))}
      >
        {stages.map((s) => (
          <option key={s} value={s}>
            {labels[s]}
          </option>
        ))}
      </select>
    </label>
  )
}

function OpportunityRow({
  notice: n,
  update,
  disabled,
}: {
  notice: Notice
  update: SaveNotice
  disabled: boolean
}) {
  const { t } = useLanguage()
  const check = assessment(n)
  const dates = applicationDates(n)
  const disputed = deadlineConflict(n)
  const base = '#notice/' + n.id
  const owner = institutionOf(n)
  return (
    <article className="opportunity-row">
      <header>
        <div className="meta">
          {categoryName(n.category, t)}
          {owner && ' · ' + owner}
        </div>
        <h2>
          <a href={base}>
            {n.title} <ArrowUpRight />
          </a>
        </h2>
        <p className="subtle">
          {t('Updated', 'የተዘመነው')}{' '}
          {new Date(n.updated || n.created).toLocaleDateString(dateLocale(t), {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })}
        </p>
        <Saved />
      </header>
      <div className="opportunity-detail">
        <a href={base + '/dates'} className={disputed ? 'check-dates' : undefined}>
          <CalendarDays />
          {disputed
            ? t('Possible conflict · Compare deadlines', 'ቀናቱ ይለያያሉ · ያነጻጽሩ') +
              (dates.length ? ' · ' + dates.map((f) => dateHeading(f.value, t)).join(' / ') : '')
            : dates[0]
              ? dateHeading(dates[0].value, t)
              : t('No confirmed deadline', 'የተረጋገጠ ቀነ ገደብ የለም')}
        </a>
        <a href={base + '/eligibility'}>
          {t('Eligibility', 'ብቁነት')} ·{' '}
          {check.total === 0
            ? t('Not stated', 'አልተገለጸም')
            : !check.entered
              ? t('Not assessed', 'አልተመዘነም')
              : check.fails
                ? t('Unmet conditions', 'ያልተሟሉ መስፈርቶች')
                : check.unknown
                  ? t('Needs review', 'ያረጋግጡ')
                  : t('Listed checks met', 'የተገለጹት ተሟልተዋል')}
        </a>
        <a href={base + '/tasks'} className="roadmap-link">
          {t('Roadmap', 'ዕቅድ')}
          <ProgressLine {...progress(n)} />
        </a>
      </div>
      <StatusPicker notice={n} update={update} disabled={disabled} />
    </article>
  )
}
export function Opportunities({
  items,
  update,
  disabled,
}: {
  items: Notice[]
  update: SaveNotice
  disabled: boolean
}) {
  const { t } = useLanguage()
  const [stage, setStage] = useState('')
  const [query, search] = useState('')
  const labels = stageLabels(t)
  const result = items
    .filter(
      (n) =>
        (!stage || stage === (n.opportunity?.stage || 'saved')) &&
        [n.title, n.category, categoryName(n.category, t), institutionOf(n)].some((v) =>
          v?.toLowerCase().includes(query.toLowerCase().trim()),
        ),
    )
    .sort((a, b) => (b.updated || b.created) - (a.updated || a.created))
  return (
    <div className="container-page opportunities">
      <header className="page-title">
        <h1>{t('My opportunities', 'የትምህርት ዕድሎቼ')}</h1>
        <p>
          {t(
            'Every saved notice starts here. Review requirements and track each application at your own pace.',
            'የተቀመጡ ማስታወቂያዎችን እዚህ ያገኛሉ። መስፈርቶችን ያረጋግጡ፣ የእያንዳንዱን ማመልከቻ ሂደት ይከታተሉ።',
          )}
        </p>
      </header>
      {items.length ? (
        <>
          <div className="opportunity-filters">
            <label className="search">
              <Search />
              <input
                type="search"
                value={query}
                aria-label={t('Search opportunities', 'ዕድሎችን ይፈልጉ')}
                placeholder={t('Search by opportunity or provider', 'በዕድል ወይም በድርጅት ስም ይፈልጉ')}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <label className="field">
              <span className="sr-only">{t('Filter by status', 'በሁኔታ ይለዩ')}</span>
              <select value={stage} onChange={(e) => setStage(e.target.value)}>
                <option value="">{t('All statuses', 'ሁሉም ሁኔታዎች')}</option>
                {stages.map((s) => (
                  <option key={s} value={s}>
                    {labels[s]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {result.map((n) => (
            <OpportunityRow key={n.id} notice={n} disabled={disabled} update={update} />
          ))}
          {!result.length && (
            <EmptyState title={t('No matching opportunities', 'ተዛማጅ ዕድሎች የሉም')}>
              <Button
                variant="link"
                onClick={() => {
                  setStage('')
                  search('')
                }}
              >
                {t('Clear filters', 'ማጣሪያዎችን አጽዳ')}
              </Button>
            </EmptyState>
          )}
        </>
      ) : (
        <EmptyState title={t('Start with an announcement', 'በማስታወቂያ ይጀምሩ')} action>
          {t(
            'Read a scholarship or admission notice and select Save offline to track it here.',
            'የትምህርት ዕድል ወይም የቅበላ ማስታወቂያ ያንብቡና እዚህ ለመከታተል ያስቀምጡ።',
          )}
        </EmptyState>
      )}
    </div>
  )
}
