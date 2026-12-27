'use client'
import { dateHeading } from '@/lib/calendar-dates'
import { dateLocale } from '@/lib/types'
import { useState } from 'react'
import { ExternalLink, BookPlus, Search, Globe } from 'lucide-react'
import {
  researchFindings,
  requirementDifferences,
  sections,
  suggestedSearch,
  searchTargets,
  website,
  type WebSource,
} from '@/lib/research'
import { timelineFor } from '@/lib/timeline'
import { localDay } from '@/lib/reminders'
import { institutionOf, type SaveNotice } from '@/lib/opportunity'
import type { Fact, Notice } from '@/lib/types'
import { useLanguage } from './common'
import { Button } from './ui/button'
import { Findings } from './insights'
import { SourceEditor } from './research-source'
import { PublicSource } from './public-source'

function PublicSearch({ notice: n, online }: { notice: Notice; online: boolean }) {
  const { t } = useLanguage()
  const [query, edit] = useState(() => suggestedSearch(n))
  return (
    <details className="research-search">
      <summary>
        <Search />
        {t('Find public sources', 'ይፋዊ ምንጮችን ይፈልጉ')}
      </summary>
      <p className="subtle">
        {t(
          'Review the search terms and remove private details. Only the search you open goes to Google Search in a new tab.',
          'የፍለጋ ቃላቱን ይመልከቱና የግል መረጃን ያስወግዱ። የመረጡት ፍለጋ ብቻ በአዲስ ትር ወደ Google ፍለጋ ይላካል።',
        )}
      </p>
      {/Addis Ababa University|አዲስ አበባ ዩኒቨርሲቲ/i.test(query) && online && (
        <a
          className="citation"
          target="_blank"
          rel="noopener noreferrer"
          href="https://admission.aau.edu.et/faq"
        >
          {t('Addis Ababa University admissions FAQ', 'የአዲስ አበባ ዩኒቨርሲቲ የቅበላ ጥያቄዎች')}{' '}
          <ExternalLink />
        </a>
      )}
      <label className="field">
        {t('Opportunity and provider', 'ዕድልና ሰጪ')}
        <input maxLength={200} value={query} onChange={(e) => edit(e.target.value)} />
      </label>
      {online ? (
        query.trim() &&
        searchTargets(query).map((q) => (
          <a
            className="citation"
            key={q.url}
            href={q.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {q.text}
            <ExternalLink />
          </a>
        ))
      ) : (
        <p>
          {t(
            'Connect to search the web. Saved sources are available below.',
            'ለመፈለግ በይነመረብ ያገናኙ። የተቀመጡ ምንጮችን ከታች ያገኛሉ።',
          )}
        </p>
      )}
    </details>
  )
}
export function Research({
  notice: n,
  select,
  save,
  online,
  saved,
  disabled,
  go,
}: {
  notice: Notice
  select: (f: Fact) => void
  save: SaveNotice
  online: boolean
  saved: boolean
  disabled: boolean
  go: (tab: string) => void
}) {
  const { t } = useLanguage()
  const [editing, edit] = useState<WebSource | 'new' | 'lookup'>()
  const sources = n.research || []
  const findings = researchFindings(n)
  const labels = {
    overview: t('Opportunity and benefits', 'ዕድሉና ጥቅሞቹ'),
    eligibility: t('Additional eligibility information', 'ተጨማሪ የብቁነት መረጃ'),
    application: t('Application process and contacts', 'የማመልከቻ ሂደትና አድራሻዎች'),
    dates: t('Important dates', 'አስፈላጊ ቀናት'),
    updates: t('Other findings and updates', 'ሌሎች መረጃዎችና ለውጦች'),
  }
  const provider = institutionOf(n)
  const facts = n.facts.filter((f) =>
    ['purpose', 'audience', 'eligibility', 'restriction', 'date'].includes(f.kind),
  )
  const dates = timelineFor(n)
  const conflicts = dates.filter((d) => d.conflict)
  const outdated = dates.some(
    (e) => e.source === 'web' && e.kind === 'deadline' && e.iso && e.iso < localDay(new Date()),
  )
  const requirements = requirementDifferences(n)
  const reference = (s: WebSource) => (
    <a className="reference" href={s.url} target="_blank" rel="noopener noreferrer">
      [{sources.indexOf(s) + 1}] {website(s.url)} <ExternalLink />
    </a>
  )
  return (
    <section className="research">
      <h2>{t('Research this opportunity', 'ዕድሉን ይመርምሩ')}</h2>
      <p className="subtle">
        {t(
          'Check a provider page or add a public source. NoticeLens compares the passages you select with your notice on this device.',
          'የተቋሙን ገጽ ይመልከቱ ወይም ይፋዊ ምንጭ ያክሉ። NoticeLens የመረጧቸውን ጥቅሶች ከሰነዱ ጋር በመሣሪያዎ ላይ ያወዳድራል።',
        )}
      </p>
      <div className="buttons mt-4">
        <Button disabled={disabled || !online} onClick={() => edit('lookup')}>
          <Globe /> {t('Check a provider page', 'የተቋሙን ገጽ ይመልከቱ')}
        </Button>
        <Button
          variant="outline"
          disabled={disabled || sources.length >= 12}
          onClick={() => edit('new')}
        >
          <BookPlus />
          {t('Add source', 'ምንጭ ይጨምሩ')}
        </Button>
      </div>
      {!online && (
        <p className="subtle mt-3">
          {t(
            'Saved sources are available. Connect to check for updates.',
            'የተቀመጡ ምንጮችን ማንበብ ይችላሉ። ለአዳዲስ መረጃዎች በይነመረብ ያገናኙ።',
          )}
        </p>
      )}
      <PublicSearch notice={n} online={online} />
      {sources.length >= 12 && (
        <p>
          {t('Source limit reached. Remove a source to add another.', 'ሌላ ምንጭ ለማከል አንድ ምንጭ ያስወግዱ።')}
        </p>
      )}
      {editing === 'lookup' ? (
        <PublicSource
          {...{ save, saved, disabled, online }}
          notice={n}
          close={() => edit(undefined)}
        />
      ) : (
        editing && (
          <SourceEditor
            {...{ save, saved, disabled }}
            notice={n}
            initial={editing === 'new' ? undefined : editing}
            close={() => edit(undefined)}
          />
        )
      )}
      <div className="report-part">
        <h3>{t('Uploaded document', 'የተጫነው ሰነድ')}</h3>
        <p>
          {n.title}
          {provider && ' · ' + provider}
        </p>
        {n.provider && n.summary && (
          <details>
            <summary>{t('AI explanation', 'የAI ማብራሪያ')}</summary>
            <p>{n.summary}</p>
          </details>
        )}
        <details>
          <summary>
            {t('Check original findings', 'የመጀመሪያውን መረጃ ያረጋግጡ')} ({facts.length})
          </summary>
          <Findings notice={n} select={select} items={facts} />
        </details>
      </div>
      {!sources.length ? (
        <p className="subtle">
          {t(
            'No external findings yet. Add a source to compare dates and requirements.',
            'ገና የውጭ መረጃ የለም። ቀናትንና መስፈርቶችን ለማወዳደር ምንጭ ያክሉ።',
          )}
        </p>
      ) : (
        <>
          <div className="report-part">
            <h3>{t('Differences to review', 'የሚጣሩ ልዩነቶች')}</h3>
            {outdated && (
              <p className="caution">
                {t(
                  'A web deadline has passed. Check the application year.',
                  'በድረ ገጹ የተጠቀሰ ቀነ ገደብ አልፏል። የማመልከቻውን ዓመት ያረጋግጡ።',
                )}
              </p>
            )}
            {!!conflicts.length && (
              <div className="caution">
                <strong>{t('Possible deadline conflict', 'የቀነ ገደብ ልዩነት')}</strong>
                {conflicts.map((e, i) => (
                  <p key={i}>
                    {dateHeading(e.original, t)} ·{' '}
                    {e.citation ? e.citation.title : t('Uploaded notice', 'የተጫነ ሰነድ')}
                  </p>
                ))}
                <Button size="sm" variant="link" onClick={() => go('dates')}>
                  {t('Compare timeline', 'ቀናቱን ያወዳድሩ')}
                </Button>
              </div>
            )}
            {requirements.map(({ quote, finding }, i) => (
              <div key={i} className="caution">
                <strong>{t('Possible requirement conflict', 'የመስፈርት ልዩነት')}</strong>
                <p>
                  {t('Notice', 'ማስታወቂያ')} · {quote}
                </p>
                <p>
                  {t('Web', 'ድረ ገጽ')} · {finding.quote}
                </p>
                {reference(finding.source)}
              </div>
            ))}
            {!requirements.length && !conflicts.length && (
              <p className="subtle">
                {t(
                  'No obvious conflict detected. Compare the wording and application cycle yourself.',
                  'ግልጽ ግጭት አልተገኘም። ቃላቱንና የማመልከቻውን ዙር ያወዳድሩ።',
                )}
              </p>
            )}
          </div>
          <div className="report-part">
            <h3>{t('External findings', 'ከውጭ የተገኙ መረጃዎች')}</h3>
            <p className="subtle">
              {t(
                'Unverified excerpts from your sources, up to 120 per source. Confirm details with the provider before applying.',
                'ከእያንዳንዱ ምንጭ እስከ 120 ያልተረጋገጡ ጥቅሶች። ከማመልከትዎ በፊት ከተቋሙ ያረጋግጡ።',
              )}
            </p>
            {sections.map((key) => {
              const entries = findings.filter((f) => f.section === key)
              return (
                <details key={key} open={key === 'dates' && !!entries.length}>
                  <summary>
                    {labels[key]} ({entries.length})
                  </summary>
                  {entries.length ? (
                    entries.map((f, i) => (
                      <div className="web-quote" key={i}>
                        <blockquote>{f.quote}</blockquote>
                        {reference(f.source)}
                        <p className="subtle">
                          {f.inNotice
                            ? t('Also in uploaded text', 'በተጫነው ሰነድም ይገኛል')
                            : t('No identical passage in notice', 'ተመሳሳይ ጽሑፍ በሰነዱ አልተገኘም')}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="subtle">
                      {t('No matching passage in the supplied material.', 'ከምንጮቹ ተዛማጅ ጽሑፍ አልተገኘም።')}
                    </p>
                  )}
                </details>
              )
            })}
          </div>
          <div className="report-part">
            <h3>{t('Sources and references', 'ምንጮችና ዋቢዎች')}</h3>
            {sources.map((s) => (
              <div key={s.id} className="web-quote">
                <strong>{s.title}</strong>
                <br />
                {reference(s)}
                <p className="subtle">
                  {s.origin === 'provider-page'
                    ? t('Provider page checked ', 'የተቋሙ ገጽ የታየው ') +
                      new Date(s.added).toLocaleDateString(dateLocale(t))
                    : s.type === 'provider'
                      ? t('Marked official by you', 'በእርስዎ ይፋዊ ተብሎ የተመደበ')
                      : s.type === 'third-party'
                        ? t('Third party', 'ሌላ ወገን')
                        : t('Unverified publisher', 'ያልተረጋገጠ አሳታሚ')}{' '}
                  ·{' '}
                  {s.published
                    ? t('Published ', 'የታተመው ') + s.published
                    : t('Publication date unknown', 'የሕትመት ቀን አልታወቀም')}
                </p>
                <Button size="sm" variant="link" onClick={() => edit(s)}>
                  {t('Review source', 'ምንጭ ይመልከቱ')}
                </Button>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
