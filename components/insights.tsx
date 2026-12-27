'use client'
import { sourceReference, languageName } from '@/lib/types'
import { CalendarDays, ChevronRight, CheckCircle2, CircleAlert, FileSearch } from 'lucide-react'
import { useState } from 'react'
import { SectionTranslation } from './section-translation'
import type { SaveNotice } from '@/lib/opportunity'
import { readingGuide } from '@/lib/reading-guide'
import { dateHeading } from '@/lib/calendar-dates'
import { sectionKind } from '@/lib/layout'
import { detect, metadataLine, splitSentences } from '@/lib/analysis'
import { deadlineConflict, overviewDates } from '@/lib/timeline'
import { support, uniquePassages } from '@/lib/evidence'
import { passageId } from '@/lib/passage'
import { Button } from './ui/button'
import { useLanguage } from './common'
import { keyOf, sourceStatus, type Fact, type Notice } from '@/lib/types'
type Props = { notice: Notice; select: (f: Fact) => void }
export function FactLine({ fact: f, notice: n, select }: Props & { fact: Fact }) {
  const { t } = useLanguage()
  const date = f.kind === 'date'
  const level = support(f, n)
  const flag = level !== 'direct'
  if (level === 'missing')
    return (
      <p className="caution">
        {t('Not found · No matching passage. Check the original.', 'አልተገኘም። ዋናውን ሰነድ ያረጋግጡ።')}
      </p>
    )
  return (
    <button
      type="button"
      onClick={() => select(f)}
      className={'fact ' + (date ? 'date' : '')}
      title={t('Show evidence', 'ምንጭ አሳይ')}
    >
      <span className="fact-main">
        {date && (
          <b>
            <CalendarDays />
            {dateHeading(f.value, t)}
          </b>
        )}
        <span lang={n.language}>{f.kind === 'term' ? f.value : f.quote}</span>
        {f.note && (
          <span className="fact-note">
            {n.provider ? t('AI explanation', 'የAI ማብራሪያ') : t('Definition', 'ትርጉም')} · {f.note}
          </span>
        )}
        <span className={'meta ' + (flag ? 'flag' : '')}>
          {flag ? <CircleAlert /> : <CheckCircle2 />}
          {sourceStatus(f, n, t)} · {sourceReference(n, f.page, t)}
          {f.optional ? ' · ' + t('Optional', 'አማራጭ') : ''}
        </span>
      </span>
      <ChevronRight />
    </button>
  )
}
export function Findings({
  notice: n,
  select,
  items,
  empty,
}: Props & { items: Fact[]; empty?: string }) {
  const { t } = useLanguage()
  return items.length ? (
    <div>
      {uniquePassages(items, n).map((f, i) => (
        <FactLine key={i} fact={f} notice={n} select={select} />
      ))}
    </div>
  ) : (
    <p className="subtle">
      {empty ||
        t(
          'No matching passage found. Check the original for details.',
          'ተዛማጅ ጽሑፍ አልተገኘም። ዋናውን ሰነድ ያረጋግጡ።',
        )}
    </p>
  )
}
export function OverviewPanel({ notice: n, select, go }: Props & { go: (s: string) => void }) {
  const { t, language } = useLanguage()
  const sample = n.id === 'example'
  function displayText(original?: string) {
    if (!sample || !original || language === n.language) return original
    return (
      n.translations.find((x) => x.target === language && x.original === original)?.translated ??
      original
    )
  }
  const disputed = deadlineConflict(n)
  const guide = n.summary || sample ? [] : readingGuide(n, language, disputed)
  const dateFacts = overviewDates(n)
  const main = n.facts.filter(
    (f) => f.kind === 'institution' || f.kind === 'purpose' || f.kind === 'audience',
  )
  const missing = uniquePassages(n.facts, n).filter((f) => f.uncertain || f.kind === 'unclear')
  const first = n.pages.findIndex((p) => p.text.length > 0)
  const opening =
    !main.length &&
    !guide.length &&
    splitSentences(n.pages[first]?.text || '').find(
      (line) =>
        line !== n.title &&
        line.length >= 5 &&
        !sectionKind(line) &&
        !metadataLine(line) &&
        line.length <= 600,
    )
  const unreadable = n.pages.flatMap((p, i) => (p.text ? [] : [i + 1]))
  // Never let opening prose or document examples push a condition out of view.
  const requirements = uniquePassages(
    n.facts.filter((f) => f.kind === 'eligibility' || f.kind === 'requirement'),
    n,
  )
  const inIntro = new Set(main.map((f) => passageId(f, n.pages)))
  const overviewRequirements = requirements.length
    ? requirements.filter((f) => !inIntro.has(passageId(f, n.pages)))
    : n.facts.filter((f) => f.kind === 'document').slice(0, 2)
  return (
    <>
      <section>
        <div className="kicker">
          <FileSearch />
          {sample
            ? t('Example analysis', 'የትንታኔ ምሳሌ')
            : n.provider
              ? t('AI explanation · Gemini', 'የAI ማብራሪያ · Gemini')
              : t('On-device extraction', 'በመሣሪያ የተነበበ')}
        </div>
        <h2>{t('What this notice means', 'የማስታወቂያው ትርጉም')}</h2>
        {n.summary ? (
          <>
            <p className="summary">{displayText(n.summary)}</p>
            <p>{displayText(n.explanation)}</p>
            {!sample && (
              <p className="subtle">
                {t(
                  'AI text may contain mistakes. Verify facts below.',
                  'የAI ጽሑፍ ስህተት ሊኖረው ይችላል። ከታች ያረጋግጡ።',
                )}
              </p>
            )}
          </>
        ) : (
          <>
            {!!main.length && <Findings notice={n} select={select} items={main} />}
            {!!guide.length && (
              <ul className="reading-guide">
                {guide.map(({ fact, text }) => (
                  <li key={keyOf(fact)}>
                    <button onClick={() => select(fact)}>
                      <span>{text}</span>
                      <small>
                        {sourceReference(n, fact.page, t)}
                        <ChevronRight />
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {opening && (
              <button
                className="excerpt"
                lang={n.language}
                onClick={() =>
                  select({ page: first + 1, kind: 'purpose', value: opening, quote: opening })
                }
              >
                {opening}
                <span className="meta mt-2">
                  {sourceReference(n, first + 1, t)} <ChevronRight />
                </span>
              </button>
            )}
            <p className="subtle">
              {guide.length
                ? t(
                    'Selected points in plain language. Open each one to check the original wording.',
                    'ከሰነዱ የተመረጡ ነጥቦች በቀላሉ ተገልጸዋል። ዋናውን ጽሑፍ ለማየት እያንዳንዱን ይክፈቱ።',
                  )
                : t('Select a finding to check the original wording.', 'ዋናውን ጽሑፍ ለማየት ውጤቱን ይምረጡ።')}
            </p>
          </>
        )}
        {!sample && (
          <div className="buttons mt-4">
            <Button variant="outline" onClick={() => go('research')}>
              {t('Research this opportunity', 'ዕድሉን ይመርምሩ')}
              <ChevronRight />
            </Button>
            <Button variant="link" onClick={() => go('eligibility')}>
              {t('Check eligibility', 'ብቁነትን ያረጋግጡ')}
            </Button>
          </div>
        )}
        {!!n.summary && !!main.length && <Findings notice={n} select={select} items={main} />}
      </section>
      {!!unreadable.length && (
        <div className="caution">
          {t('Could not read these pages. Check the originals.', 'እነዚህ ገጾች አልተነበቡም። ዋናውን ያረጋግጡ።')}{' '}
          {unreadable.join(', ')}
        </div>
      )}
      {n.pages.some((p) => p.ocr) && (
        <div className="caution">
          {t(
            'Some text was read from a scan. Compare names, dates and numbers with the image.',
            'ጽሑፉ ከፎቶ ተነቧል። ስሞችን፣ ቀናትንና ቁጥሮችን ከምስሉ ጋር ያረጋግጡ።',
          )}
        </div>
      )}
      <section>
        <h3>{t('Important dates', 'አስፈላጊ ቀናት')}</h3>
        {disputed && (
          <button className="citation check-dates" onClick={() => go('dates')}>
            <CircleAlert />
            {t('Possible conflict · Compare deadlines', 'ቀናቱ ይለያያሉ · ያነጻጽሩ')} <ChevronRight />
          </button>
        )}
        <Findings
          notice={n}
          select={select}
          items={dateFacts.slice(0, 2)}
          empty={t(
            'No explicit date found. Check the notice before making plans.',
            'ግልጽ ቀን አልተገኘም። ማስታወቂያውን ያረጋግጡ።',
          )}
        />
        {!sample && !!dateFacts.length && (
          <Button variant="outline" size="sm" onClick={() => go('dates')}>
            <CalendarDays />
            {t('Dates and reminders', 'ቀናትና ማስታወሻዎች')}
          </Button>
        )}
        {dateFacts.length > 2 && (
          <Button variant="link" onClick={() => go('dates')}>
            {t('All dates', 'ሁሉም ቀናት')}
          </Button>
        )}
      </section>
      <section>
        <h3>{t('Eligibility and requirements', 'ብቁነት እና መስፈርቶች')}</h3>
        <Findings notice={n} select={select} items={overviewRequirements} />
        <div className="buttons mt-2">
          <Button variant="outline" size="sm" onClick={() => go('eligibility')}>
            {t('Check eligibility', 'ብቁነት ይፈትሹ')}
          </Button>
          <Button variant="link" size="sm" onClick={() => go('tasks')}>
            {t('Application roadmap', 'የማመልከቻ ዕቅድ')}
            <ChevronRight />
          </Button>
        </div>
        <Button variant="link" onClick={() => go('prepare')}>
          {t('See what to prepare', 'ምን ማዘጋጀት እንዳለብዎ ይዩ')}
          <ChevronRight />
        </Button>
      </section>
      {(!!missing.length || !!n.warnings?.length) && (
        <section>
          <h3>{t('Missing or unclear', 'ያልተጠቀሰ ወይም ግልጽ ያልሆነ')}</h3>
          {n.warnings?.map((m, i) => (
            <p className="subtle" key={i}>
              {m === 'layout'
                ? t(
                    'Some lines may be incomplete or repeated. Check the original wording, especially amounts and eligibility criteria.',
                    'አንዳንድ መስመሮች ላይሟሉ ወይም ሊደጋገሙ ይችላሉ። በተለይ መጠኖችንና የብቁነት መስፈርቶችን ከዋናው ሰነድ ያረጋግጡ።',
                  )
                : m === 'eligibility-review'
                  ? t(
                      'Some lines in the eligibility section need manual review. Check that section in the original notice.',
                      'በብቁነት ክፍል ያሉ አንዳንድ መስመሮችን በዋናው ሰነድ ላይ ያረጋግጡ።',
                    )
                  : m === 'limit'
                    ? t('Finding limit reached. Check the remaining pages.', 'ቀሪዎቹን ገጾች ያረጋግጡ።')
                    : m}
            </p>
          ))}
          {!!missing.length && <Findings notice={n} select={select} items={missing} />}
        </section>
      )}
    </>
  )
}
export function TranslationPanel({
  notice: n,
  save,
  saved,
  busy,
  page,
  setPage,
}: {
  notice: Notice
  save: SaveNotice
  saved: boolean
  busy: boolean
  page: number
  setPage: (p: number) => void
}) {
  const { t } = useLanguage()
  const pageText = n.pages[page - 1].text
  const [selected, choose] = useState('')
  const group = (kinds: Fact['kind'][]) =>
    [
      ...new Set(
        n.facts
          .filter((f) => kinds.includes(f.kind) && support(f, n) !== 'missing')
          .map((f) => f.quote),
      ),
    ].join('\n')
  const texts = [
    { id: 'summary', text: n.summary, page: undefined, label: t('Summary', 'ማጠቃለያ') },
    { id: 'explanation', text: n.explanation, page: undefined, label: t('Explanation', 'ማብራሪያ') },
    {
      id: 'eligibility',
      text: group(['eligibility', 'restriction']),
      page: undefined,
      label: t('Eligibility and restrictions', 'ብቁነትና ክልከላዎች'),
    },
    {
      id: 'prepare',
      text: group(['requirement', 'document', 'instruction']),
      page: undefined,
      label: t('Requirements and instructions', 'መስፈርቶችና መመሪያዎች'),
    },
    {
      id: 'dates',
      text: group(['date']),
      page: undefined,
      label: t('Important dates', 'አስፈላጊ ቀናት'),
    },
    {
      id: 'page',
      text: pageText,
      page,
      label: n.sourceKind === 'text' ? sourceReference(n, 1, t) : t('Original page', 'ዋናው ገጽ'),
    },
  ].filter((x): x is typeof x & { text: string } => !!x.text || x.id === 'page')
  const part =
    texts.find((x) => x.id === selected) ||
    texts.find((x) => x.id === 'summary') ||
    texts.find((x) => x.id === 'page')!
  const tr = n.translations.find((x) => x.original === part.text && part.page === x.page)
  const am = detect(part.text) === 'am'
  return (
    <section>
      <h2>{t('Translation', 'ትርጉም')}</h2>
      <p className="subtle">
        {t(
          'Compare a section or a page with its translation. Check names and numbers against the notice.',
          'የተወሰነ ክፍልን ወይም ገጽን ከትርጉሙ ጋር ያወዳድሩ። ስሞችንና ቁጥሮችን ከዋናው ሰነድ ጋር ያረጋግጡ።',
        )}
      </p>
      <label className="field">
        {t('Section to translate', 'የሚተረጎም ክፍል')}
        <select value={part.id} onChange={(e) => choose(e.target.value)}>
          {texts.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
              {n.translations.some((v) => v.original === x.text && v.page === x.page)
                ? ' · ' + t('Translated', 'የተተረጎመ')
                : ''}
            </option>
          ))}
        </select>
      </label>
      {part.id === 'page' && n.pages.length > 1 && (
        <label className="field">
          {t('Page', 'ገጽ')}
          <select value={page} onChange={(e) => setPage(+e.target.value)}>
            {n.pages.map((_, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
      )}
      {n.sourceKind !== 'text' &&
        part.id === 'page' &&
        n.translations.some((v) => v.page !== undefined) && (
          <div className="buttons">
            {n.translations
              .filter((v) => v.page)
              .map((v) => (
                <Button key={v.page} variant="link" onClick={() => setPage(v.page!)}>
                  {t('Translated page ', 'የተተረጎመ ገጽ ')}
                  {v.page}
                </Button>
              ))}
          </div>
        )}
      <div className="translation">
        <h3>
          {part.label} · {languageName(am ? 'am' : 'en', t)}
        </h3>
        <p className="translated" lang={am ? 'am' : 'en'}>
          {part.text || t('No text on this page.', 'በዚህ ገጽ ላይ ጽሑፍ የለም።')}
        </p>
        {tr ? (
          <>
            <h3>
              {n.id === 'example'
                ? t('Example', 'ምሳሌ')
                : tr.by === 'student'
                  ? t('My translation', 'የእኔ ትርጉም')
                  : 'Gemini'}{' '}
              · {languageName(tr.target, t)}
            </h3>
            <p className="translated" lang={tr.target}>
              {tr.translated}
            </p>
          </>
        ) : n.id === 'example' ? (
          <p className="subtle">
            {t(
              'Choose Summary, Explanation or Original page for an example translation.',
              'ለትርጉም ምሳሌ ማጠቃለያን፣ ማብራሪያን ወይም ዋናውን ገጽ ይምረጡ።',
            )}
          </p>
        ) : null}
        {n.id !== 'example' && !!part.text && (!tr || tr.by === 'student') && (
          <SectionTranslation
            key={part.id + '-' + page}
            {...{ save, saved, busy }}
            notice={n}
            text={part.text}
            page={part.page}
            previous={tr}
          />
        )}
      </div>
    </section>
  )
}
