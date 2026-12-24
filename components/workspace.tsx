'use client'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  HardDriveDownload,
  Trash2,
  FileText,
  ScanText,
  ChevronDown,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react'
import { ErrorState, ProcessingState, Saved, useLanguage } from './common'
import { Dialog } from './ui/dialog'
import { Button } from './ui/button'
import { DocumentPreview, EvidencePanel } from './preview'
import { ActionChecklist, OverviewPanel, TranslationPanel, Findings } from './insights'
import { keyOf, type Notice, type Fact } from '@/lib/types'
import { gemini } from '@/lib/ai/client'
import type { Result, RequestData } from '@/lib/ai/schemas'
import { detect } from '@/lib/analysis'
type Props = {
  notice: Notice
  category?: string
  online: boolean
  apiKey: string
  update: (n: Notice, persist?: boolean) => Promise<boolean>
  saving: boolean
  remove: (n: Notice) => void
  saved: boolean
}
type Operation =
  | { action: 'analyze' }
  | { action: 'translate'; text: string; page?: number }
  | { action: 'ask'; question: string }
type Answer = { answer: string; sources: { quote: string; page: number }[] }

export function Reader({
  notice: n,
  category,
  online,
  apiKey,
  update,
  saving,
  remove,
  saved,
}: Props) {
  const { t, language } = useLanguage()
  const [selected, setSelected] = useState<Fact>()
  const [page, setPage] = useState(1)
  const [textMode, setTextMode] = useState(false)
  const [mobileSource, viewSource] = useState(false)
  const [taskDialog, confirmTask] = useState<Fact>()
  const [exampleChecks, tryChecking] = useState<string[]>([])
  const [optimistic, checkNow] = useState<string[]>()
  const [request, ask] = useState<Operation>()
  const [working, start] = useState(false)
  const [question, query] = useState('')
  const [answer, setAnswer] = useState<Answer>()
  const [error, fail] = useState('')
  const [tab, open] = useState(category || 'overview')
  const operation = useRef<AbortController | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const top = useRef<HTMLDivElement>(null)
  const sample = n.id === 'example'
  const allowed = online && !working && !saving
  const tabs = [
    ['overview', t('Overview', 'አጠቃላይ')],
    ['dates', t('Dates', 'ቀናት')],
    ['prepare', t('Requirements', 'መስፈርቶች')],
    ['tasks', t('Checklist', 'የሥራ ዝርዝር')],
    ['translate', t('Translation', 'ትርጉም')],
    ['evidence', t('Evidence', 'ምንጭ')],
  ]
  useEffect(() => () => operation.current?.abort(), [])
  useEffect(() => {
    open(category || 'overview')
  }, [category])
  useEffect(() => {
    if (optimistic && optimistic.join() === n.checked.join()) checkNow(undefined)
  }, [optimistic, n.checked])
  function go(code: string) {
    fail('')
    open(code)
    setSelected(undefined)
    viewSource(false)
    panel.current?.scrollTo(0, 0)
    if (window.innerWidth <= 960) top.current?.scrollIntoView({ block: 'start' })
  }
  function select(f: Fact) {
    setSelected(f)
    setPage(f.page)
    setTextMode(true)
    if (window.innerWidth <= 960)
      requestAnimationFrame(() =>
        document.querySelector('.evidence-panel')?.scrollIntoView({ block: 'center' }),
      )
  }
  function toggle(f: Fact, consent = false) {
    const id = keyOf(f),
      list = sample ? exampleChecks : optimistic || n.checked
    const checked = list.includes(id) ? list.filter((v) => v !== id) : [...list, id]
    if (sample) {
      tryChecking(checked)
      return
    }
    if (!saved && !consent) {
      confirmTask(f)
      return
    }
    checkNow(checked)
    void update({ ...n, checked }, true).then((ok) => {
      if (!ok) checkNow(undefined)
    })
    confirmTask(undefined)
  }
  async function send() {
    if (!request || !allowed) return
    const action = request
    ask(undefined)
    start(true)
    fail('')
    const control = new AbortController()
    operation.current = control
    const { signal } = control
    const call = <R,>(data: RequestData) => gemini<R>(data, apiKey, t, signal)
    const pages = n.pages.map((p) => p.text)
    panel.current?.scrollTo(0, 0)
    try {
      if (!apiKey) {
        const response = await fetch('/api/gemini', { cache: 'no-store', signal })
        if (!response.ok)
          throw Error(t('Cannot check the provider. Reconnect and try again.', 'ግንኙነቱን ያረጋግጡ።'))
        const info = await response.json()
        if (!info.configured)
          throw Error(
            t(
              'No Gemini key configured. Your text stayed on this device. Add a session key in Settings.',
              'የGemini ቁልፍ የለም። ጽሑፉ አልተላከም። በቅንብሮች ውስጥ ቁልፍ ያስገቡ።',
            ),
          )
      }
      if (action.action === 'analyze') {
        const result = await call<Result>({ action: 'analyze', pages, language })
        const warnings = [...(n.warnings || []), ...result.missing]
        if (result.dropped)
          warnings.push(
            t(
              'Some AI findings had no exact match and were omitted.',
              'አንዳንድ የAI ውጤቶች ከምንጩ ጋር ስላልተዛመዱ ተወግደዋል።',
            ),
          )
        const facts = [...result.facts]
        for (const f of n.facts)
          if (!facts.some((a) => a.kind === f.kind && keyOf(a) === keyOf(f) && a.value === f.value))
            facts.push(f)
        if (!signal.aborted)
          await update({
            ...n,
            summary: result.summary,
            explanation: result.explanation,
            provider: 'Gemini',
            title: result.title || n.title,
            category: result.category,
            facts,
            warnings,
          })
      } else if (action.action === 'translate') {
        const target = detect(action.text) === 'am' ? 'en' : 'am'
        const parts: string[] = []
        let rest = action.text
        while (rest.length > 12000) {
          const at = rest.lastIndexOf(' ', 11500)
          if (at < 5000)
            throw Error(t('This passage is too long to translate safely.', 'ጽሑፉ ለትርጉም በጣም ረጅም ነው።'))
          parts.push(rest.slice(0, at))
          rest = rest.slice(at + 1)
        }
        parts.push(rest)
        const output: string[] = []
        for (const text of parts)
          output.push(
            (await call<{ translated: string }>({ action: 'translate', text, target })).translated,
          )
        if (!signal.aborted)
          await update({
            ...n,
            translations: [
              ...n.translations,
              { original: action.text, translated: output.join(' '), target, page: action.page },
            ],
          })
      } else {
        setAnswer(undefined)
        const answer = await call<Answer>({
          action: 'ask',
          question: action.question,
          pages,
          language,
        })
        if (!signal.aborted) setAnswer(answer)
      }
    } catch (e) {
      if (!signal.aborted)
        fail(
          e instanceof TypeError
            ? t('Connection failed. Try again when online.', 'ግንኙነት አልተገኘም።')
            : (e as Error).message,
        )
    } finally {
      if (!signal.aborted) {
        start(false)
        operation.current = null
      }
    }
  }
  function switchSource(source: boolean) {
    viewSource(source)
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start' }))
  }
  const clauses = (...kinds: Fact['kind'][]) => n.facts.filter((f) => kinds.includes(f.kind))
  const display = sample
    ? { ...n, checked: exampleChecks }
    : optimistic
      ? { ...n, checked: optimistic }
      : n
  const basic = { notice: n, select }
  const prep = clauses('eligibility', 'requirement')
  const saveLabel = t('Save offline', 'ያስቀምጡ')
  const consent =
    request?.action === 'translate'
      ? t(
          'Only the selected text will go through the NoticeLens server to Google Gemini for translation.',
          'የመረጡት ጽሑፍ ብቻ በNoticeLens አገልጋይ በኩል ለትርጉም ወደ Google Gemini ይላካል።',
        )
      : request?.action === 'ask'
        ? t(
            'Your question and the extracted text of all pages will go through the NoticeLens server to Google Gemini.',
            'ጥያቄዎና የሁሉም ገጾች ጽሑፍ በNoticeLens አገልጋይ በኩል ወደ Google Gemini ይላካሉ።',
          )
        : t(
            'The extracted text of all pages will go through the NoticeLens server to Google Gemini for analysis. The original file stays on this device.',
            'የሁሉም ገጾች ጽሑፍ በNoticeLens አገልጋይ በኩል ለትንታኔ ወደ Google Gemini ይላካል። ዋናው ፋይል በመሣሪያዎ ይቀራል።',
          )
  return (
    <div className="reader">
      <header className="reader-heading">
        <div className="reader-info">
          <a href={sample ? '#home' : '#notices'}>
            <ArrowLeft />
            {sample ? t('Back to example', 'ወደ ምሳሌው ተመለስ') : t('My Notices', 'ማስታወቂያዎቼ')}
          </a>
          <h1>{n.title}</h1>
          <div className="doc-meta">
            <span>
              {language === 'am'
                ? {
                    Scholarship: 'የትምህርት ዕድል',
                    Admission: 'ቅበላ',
                    Application: 'ማመልከቻ',
                    School: 'ትምህርት ቤት',
                    Notice: 'ማስታወቂያ',
                  }[n.category] || n.category
                : n.category}
            </span>
            <span>{n.language === 'en' ? 'English' : 'አማርኛ'}</span>
            {sample ? (
              <b>{t('Fictional example', 'የተዘጋጀ ምሳሌ')}</b>
            ) : saved ? (
              <Saved />
            ) : (
              <span>{t('Not saved', 'አልተቀመጠም')}</span>
            )}
          </div>
        </div>
        <div className={'buttons ' + (saved ? 'saved-actions' : '')}>
          {sample ? (
            <Button asChild>
              <a href="#new">
                {t('Analyze a document', 'ሰነድ ይተንትኑ')}
                <ArrowUpRight />
              </a>
            </Button>
          ) : (
            <>
              {!saved && (
                <Button disabled={saving || working} onClick={() => update(n, true)}>
                  <HardDriveDownload />
                  {saving ? t('Saving…', 'በማስቀመጥ ላይ…') : saveLabel}
                </Button>
              )}
              <Button
                variant="outline"
                size="icon"
                disabled={saving || working}
                title={t('Remove notice', 'ሰነዱን አስወግድ')}
                aria-label={t('Remove notice', 'ሰነዱን አስወግድ')}
                onClick={() => remove(n)}
              >
                <Trash2 />
              </Button>
            </>
          )}
        </div>
      </header>
      <div className="phone-mode switch" ref={top}>
        <button aria-pressed={!mobileSource} onClick={() => switchSource(false)}>
          <ScanText />
          {t('Analysis', 'ትንታኔ')}
        </button>
        <button aria-pressed={mobileSource} onClick={() => switchSource(true)}>
          <FileText />
          {t('Source', 'ምንጭ')} · {page}
        </button>
      </div>
      <div className={'reader-body ' + (mobileSource ? 'show-source' : 'show-analysis')}>
        <DocumentPreview
          notice={n}
          {...{ page, setPage, textMode, setTextMode, selected }}
          clear={() => setSelected(undefined)}
        />
        <section className="analysis" aria-label={t('Document analysis', 'የሰነድ ትንታኔ')}>
          <div
            className="categories"
            aria-label={t('Analysis sections', 'የትንታኔ ክፍሎች')}
            role="group"
          >
            {tabs.map(([id, label]) => (
              <button key={id} aria-pressed={tab === id} onClick={() => go(id)}>
                {label}
              </button>
            ))}
            <label className="category-select">
              {tabs.find(([id]) => id === tab)?.[1]}
              <ChevronDown />
              <select
                value={tab}
                onChange={(e) => go(e.target.value)}
                aria-label={t('Analysis section', 'የትንታኔ ክፍል')}
              >
                {tabs.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {selected && (
            <div className="source-box">
              <EvidencePanel notice={n} fact={selected} clear={() => setSelected(undefined)} />
              <Button variant="link" onClick={() => switchSource(true)}>
                {t('View highlighted passage', 'የተለየውን ጽሑፍ ይዩ')}
              </Button>
            </div>
          )}
          <div
            className="analysis-scroll"
            ref={panel}
            tabIndex={0}
            role="region"
            aria-label={t('Findings', 'ውጤቶች')}
          >
            {working && (
              <div>
                <ProcessingState>
                  {t('Waiting for Gemini…', 'የGemini መልስ በመጠበቅ ላይ…')}
                </ProcessingState>
                <Button
                  variant="outline"
                  onClick={() => {
                    operation.current?.abort()
                    start(false)
                  }}
                >
                  {t('Stop waiting', 'መጠበቅ አቁም')}
                </Button>
              </div>
            )}
            {error && (
              <ErrorState>
                {error}{' '}
                <a href="#settings" className="underline">
                  {t('Open settings', 'ቅንብሮችን ይክፈቱ')}
                </a>
              </ErrorState>
            )}
            {tab === 'overview' && (
              <OverviewPanel
                {...basic}
                go={go}
                allowed={allowed}
                askAI={() => ask({ action: 'analyze' })}
              />
            )}
            {tab === 'dates' && (
              <section>
                <h2>{t('Important dates', 'አስፈላጊ ቀናት')}</h2>
                <p className="subtle">
                  {t(
                    'Dates are shown as written. Check the calendar, year and time with the issuing office.',
                    'ቀኖች እንደተጻፉ ቀርበዋል። ዓመቱንና ሰዓቱን ከቢሮው ያረጋግጡ።',
                  )}
                </p>
                <Findings {...basic} items={clauses('date')} />
              </section>
            )}
            {tab === 'prepare' && (
              <>
                <section>
                  <h2>{t('Eligibility and requirements', 'ብቁነትና መስፈርቶች')}</h2>
                  <Findings {...basic} items={prep} />
                </section>
                <section>
                  <h3>{t('Documents to prepare', 'የሚዘጋጁ ሰነዶች')}</h3>
                  <Findings {...basic} items={clauses('document')} />
                </section>
                <section>
                  <h3>{t('Application instructions', 'የማመልከቻ መመሪያ')}</h3>
                  <Findings {...basic} items={clauses('instruction')} />
                </section>
                <section>
                  <h3>{t('Difficult terms', 'አስቸጋሪ ቃላት')}</h3>
                  <Findings {...basic} items={clauses('term')} />
                </section>
              </>
            )}
            {tab === 'tasks' && (
              <>
                <ActionChecklist
                  notice={display}
                  select={select}
                  toggle={toggle}
                  disabled={working || saving}
                />
                {sample && (
                  <p className="subtle">
                    {t('This example resets when you leave.', 'ይህ ምሳሌ ከገጹ ሲወጡ ይጀምራል።')}
                  </p>
                )}
              </>
            )}
            {tab === 'translate' && (
              <TranslationPanel
                notice={n}
                page={page}
                allowed={allowed}
                setPage={(p) => {
                  setSelected(undefined)
                  setPage(p)
                }}
                ask={(text, page) => ask({ action: 'translate', text, page })}
              />
            )}
            {tab === 'evidence' && (
              <section>
                <h2>{t('Evidence and sources', 'ማስረጃና ምንጮች')}</h2>
                <p className="subtle">
                  {t(
                    'Choose a passage to highlight it. A match means the words appear in the extracted text. Always check the original.',
                    'ለማድመቅ ጽሑፉን ይምረጡ። መዛመድ ማለት ቃላቱ በተነበበው ጽሑፍ ውስጥ አሉ ማለት ነው። ዋናውን ያረጋግጡ።',
                  )}
                </p>
                <Findings {...basic} items={n.facts} />
              </section>
            )}
            {!sample && tab === 'overview' && (
              <details className="ask">
                <summary>{t('Ask about this notice', 'ስለ ማስታወቂያው ይጠይቁ')}</summary>
                <label className="field">
                  {t('Question for Gemini', 'ጥያቄ ለGemini')}
                  <textarea
                    maxLength={600}
                    rows={3}
                    value={question}
                    onChange={(e) => {
                      query(e.target.value)
                      setAnswer(undefined)
                    }}
                  />
                </label>
                <Button
                  variant="outline"
                  disabled={!allowed || !question.trim()}
                  onClick={() => ask({ action: 'ask', question })}
                >
                  {t('Ask Gemini', 'Geminiን ይጠይቁ')}
                </Button>
                {answer && (
                  <div role="status">
                    <p>
                      {answer.answer ||
                        t('No supported answer in this document.', 'በሰነዱ ውስጥ የተደገፈ መልስ የለም።')}
                    </p>
                    {!!answer.sources.length && (
                      <Findings
                        {...basic}
                        items={answer.sources.map((s) => ({
                          ...s,
                          kind: 'purpose',
                          value: s.quote,
                        }))}
                      />
                    )}
                  </div>
                )}
              </details>
            )}
          </div>
        </section>
      </div>
      <Dialog
        open={!!taskDialog}
        onClose={() => confirmTask(undefined)}
        title={t('Keep your progress?', 'ለውጦችን ያስቀምጡ?')}
        description={t(
          'Save this notice, including the original file, in this browser to update the checklist offline.',
          'ዋናውን ፋይልና የሥራ ዝርዝሩን በዚህ አሳሽ ያስቀምጡ።',
        )}
        close={t('Close', 'ዝጋ')}
      >
        <div className="buttons">
          <Button onClick={() => taskDialog && toggle(taskDialog, true)}>{saveLabel}</Button>
          <Button variant="outline" onClick={() => confirmTask(undefined)}>
            {t('Cancel', 'ተው')}
          </Button>
        </div>
      </Dialog>
      <Dialog
        open={!!request}
        onClose={() => ask(undefined)}
        title={t('Send text to Gemini?', 'ጽሑፍ ወደ Gemini ይላክ?')}
        description={consent}
        close={t('Close', 'ዝጋ')}
      >
        <p className="note">
          <ShieldCheck />
          {t(
            'Google’s data policies apply. Avoid sharing sensitive personal information. AI results may contain errors.',
            'የGoogle የውሂብ ፖሊሲ ተፈጻሚ ነው። ሚስጥራዊ መረጃ አይላኩ። የAI መልስ ስህተት ሊኖረው ይችላል።',
          )}
        </p>
        <div className="buttons">
          <Button disabled={!allowed} onClick={send}>
            {t('Send to Gemini', 'ወደ Gemini ላክ')}
          </Button>
          <Button variant="outline" onClick={() => ask(undefined)}>
            {t('Cancel', 'ተው')}
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
