'use client'
import {
  CalendarDays,
  CheckCheck,
  ChevronRight,
  Quote,
  CheckCircle2,
  CircleAlert,
  FileSearch,
  Languages,
} from 'lucide-react'
import { Button } from './ui/button'
import { EmptyState, useLanguage } from './common'
import { keyOf, tasksOf, sourceStatus, type Fact, type Notice } from '@/lib/types'
type Props = { notice: Notice; select: (f: Fact) => void }
export function FactLine({ fact: f, notice: n, select }: Props & { fact: Fact }) {
  const { t } = useLanguage()
  const date = f.kind === 'date'
  const flag = f.uncertain || n.pages[f.page - 1].ocr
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
            {f.value}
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
          {sourceStatus(f, n, t)} · {t('Page', 'ገጽ')} {f.page}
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
      {items.map((f, i) => (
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
export function ActionChecklist({
  notice: n,
  select,
  toggle,
  disabled,
}: Props & { toggle: (f: Fact) => void; disabled: boolean }) {
  const { t } = useLanguage()
  const tasks = tasksOf(n)
  const done = tasks.filter((f) => n.checked.includes(keyOf(f))).length
  return (
    <section>
      <h2>{t('Action checklist', 'የሥራ ዝርዝር')}</h2>
      {!tasks.length ? (
        <EmptyState title={t('No clear tasks found', 'ግልጽ ተግባር አልተገኘም')}>
          {t(
            'Review the source for instructions and unresolved details.',
            'መመሪያዎችን እና ያልተገለጹ ነጥቦችን በዋናው ሰነድ ውስጥ ያረጋግጡ።',
          )}
        </EmptyState>
      ) : (
        <>
          <p className="note" role="status">
            <CheckCheck />
            {done} / {tasks.length} {t('completed', 'ተጠናቅቋል')}
          </p>
          {tasks.map((f) => {
            const id = keyOf(f)
            const checked = n.checked.includes(id)
            const explicit =
              /\b(required|must|mandatory|shall|submit|bring|complete|apply|attach|upload|register)\b|ይገባል|አለባቸው|ያቅርቡ/i.test(
                f.quote,
              )
            return (
              <div key={id} className={'task ' + (checked ? 'done' : '')}>
                <label>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => toggle(f)}
                  />
                  <span lang={n.language}>{f.quote}</span>
                </label>
                <div>
                  <span>
                    {f.optional
                      ? t('Optional', 'አማራጭ')
                      : explicit
                        ? t('Required', 'አስፈላጊ')
                        : t('Check requirement', 'መስፈርቱን ያረጋግጡ')}
                  </span>
                  <button onClick={() => select(f)}>
                    <Quote />
                    {t('Page', 'ገጽ')} {f.page}
                  </button>
                </div>
              </div>
            )
          })}
        </>
      )}
    </section>
  )
}
export function OverviewPanel({
  notice: n,
  select,
  askAI,
  allowed,
  go,
}: Props & { askAI: () => void; allowed: boolean; go: (s: string) => void }) {
  const { t } = useLanguage()
  const sample = n.id === 'example'
  const dateFacts = n.facts.filter((f) => f.kind === 'date')
  const main = n.facts.filter((f) => f.kind === 'purpose' || f.kind === 'audience')
  const missing = n.facts.filter((f) => f.uncertain || f.kind === 'unclear')
  const first = n.pages.findIndex((p) => p.text.length > 0)
  const opening = n.pages[first]?.text
    .trim()
    .split(/\n+/)
    .find((x) => x.trim() !== n.title && x.trim().length >= 5)
    ?.trim()
    .slice(0, 430)
  const unreadable = n.pages.flatMap((p, i) => (p.text ? [] : [i + 1]))
  // One passage may establish both eligibility and a requirement.
  const requirements = new Map<string, Fact>()
  for (const fact of n.facts) {
    if (
      ['eligibility', 'requirement', 'document'].includes(fact.kind) &&
      !requirements.has(keyOf(fact))
    ) {
      requirements.set(keyOf(fact), fact)
    }
  }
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
            <p className="summary">{n.summary}</p>
            <p>{n.explanation}</p>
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
            {opening && !main.length && (
              <button
                className="excerpt"
                lang={n.language}
                onClick={() =>
                  select({ page: first + 1, kind: 'purpose', value: opening, quote: opening })
                }
              >
                {opening}
                <span className="meta mt-2">
                  {t('Page', 'ገጽ')} {first + 1} <ChevronRight />
                </span>
              </button>
            )}
            <p className="subtle">
              {t(
                'These are passages from the document. For a plain-language explanation, request Gemini analysis.',
                'እነዚህ ከሰነዱ የተወሰዱ ጥቅሶች ናቸው። ቀላል ማብራሪያ ለማግኘት የGemini ትንታኔ ይጠይቁ።',
              )}
            </p>
            <Button onClick={askAI} disabled={!allowed} className="mt-4">
              <FileSearch />
              {t('Analyze with Gemini', 'በGemini ይተንትኑ')}
            </Button>
          </>
        )}
        {!!main.length && <Findings notice={n} select={select} items={main} />}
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
        <Findings
          notice={n}
          select={select}
          items={dateFacts.slice(0, 2)}
          empty={t(
            'No explicit date found. Check the notice before making plans.',
            'ግልጽ ቀን አልተገኘም። ማስታወቂያውን ያረጋግጡ።',
          )}
        />
        {dateFacts.length > 2 && (
          <Button variant="link" onClick={() => go('dates')}>
            {t('All dates', 'ሁሉም ቀናት')}
          </Button>
        )}
      </section>
      <section>
        <h3>{t('Eligibility and requirements', 'ብቁነት እና መስፈርቶች')}</h3>
        <Findings notice={n} select={select} items={[...requirements.values()].slice(0, 2)} />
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
              {m === 'limit'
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
  ask,
  allowed,
  page,
  setPage,
}: {
  notice: Notice
  ask: (text: string, page?: number) => void
  allowed: boolean
  page: number
  setPage: (p: number) => void
}) {
  const { t } = useLanguage()
  const pageText = n.pages[page - 1].text
  const texts = [
    ...(n.summary ? [{ text: n.summary, page: undefined, label: t('Summary', 'ማጠቃለያ') }] : []),
    { text: pageText, page, label: t('Original passage', 'ዋናው ጽሑፍ') },
  ]
  return (
    <section>
      <h2>{t('Translation', 'ትርጉም')}</h2>
      <p className="subtle">
        {t(
          'Compare each translation with the original. Verify names and numbers before acting.',
          'ትርጉሙን ከዋናው ጋር ያወዳድሩ። ስሞችንና ቁጥሮችን ያረጋግጡ።',
        )}
      </p>
      {n.pages.length > 1 && (
        <label className="field">
          {t('Page', 'ገጽ')}
          <select value={page} onChange={(e) => setPage(+e.target.value)}>
            {n.pages.map((p, i) => (
              <option key={i} value={i + 1}>
                {i + 1}
              </option>
            ))}
          </select>
        </label>
      )}
      {texts.map((part) => {
        const tr = n.translations.find((x) => x.original === part.text && part.page === x.page)
        const am =
          (part.text.match(/[\u1200-\u137f]/g)?.length || 0) >
          (part.text.match(/[a-z]/gi)?.length || 0)
        return (
          <div key={part.label} className="translation">
            <h3>{part.label}</h3>
            <p className="translated" lang={am ? 'am' : 'en'}>
              {part.text || t('No text on this page.', 'በዚህ ገጽ ላይ ጽሑፍ የለም።')}
            </p>
            {tr ? (
              <>
                <h3>
                  {n.id === 'example' ? t('Example', 'ምሳሌ') : 'Gemini'} ·{' '}
                  {tr.target === 'am' ? 'አማርኛ' : 'English'}
                </h3>
                <p className="translated" lang={tr.target}>
                  {tr.translated}
                </p>
              </>
            ) : (
              n.id !== 'example' &&
              !!part.text && (
                <Button
                  variant="outline"
                  disabled={!allowed}
                  onClick={() => ask(part.text, part.page)}
                >
                  <Languages />
                  {am
                    ? t('Translate to English', 'ወደ እንግሊዝኛ ተርጉም')
                    : t('Translate to Amharic', 'ወደ አማርኛ ተርጉም')}
                </Button>
              )
            )}
          </div>
        )
      })}
    </section>
  )
}
