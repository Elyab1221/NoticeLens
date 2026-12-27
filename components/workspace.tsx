'use client'
import { languageName, categoryName } from '@/lib/types'
import { NoticeAlerts } from './notice-alerts'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  HardDriveDownload,
  Trash2,
  FileText,
  ScanText,
  ChevronDown,
  ArrowUpRight,
} from 'lucide-react'
import { Saved, useLanguage } from './common'
import { Dialog } from './ui/dialog'
import { Button } from './ui/button'
import { DocumentPreview, EvidencePanel } from './preview'
import { ActionChecklist } from './roadmap'
import { Research } from './research'
import { NoticeTimeline } from './timeline'
import { support } from '@/lib/evidence'
import { StatusPicker } from './opportunities'
import { EligibilityPanel } from './eligibility'
import { OverviewPanel, TranslationPanel, Findings } from './insights'
import { type Notice, type Fact } from '@/lib/types'
import { PassageSearch } from './passage-search'
import type { Link } from '@/lib/cloud/model'
type Props = {
  link?: Link
  account: boolean
  notice: Notice
  category?: string
  evidenceIndex?: string
  online: boolean
  update: (n: Notice, persist?: boolean) => Promise<boolean>
  saving: boolean
  remove: (n: Notice) => void
  saved: boolean
}

export function Reader({
  notice: n,
  link,
  account,
  category,
  evidenceIndex,
  online,
  update,
  saving,
  remove,
  saved,
}: Props) {
  const { t } = useLanguage()
  const [selected, setSelected] = useState<Fact>()
  const [page, setPage] = useState(1)
  const [textMode, setTextMode] = useState(!n.original && n.id !== 'example')
  const [mobileSource, viewSource] = useState(false)
  const [taskDialog, confirmTask] = useState<string>()
  const [optimistic, checkNow] = useState<string[]>()
  const [tab, open] = useState(category || 'overview')
  const panel = useRef<HTMLDivElement>(null)
  const top = useRef<HTMLDivElement>(null)
  const sample = n.id === 'example'
  const tabs = [
    ['overview', t('Overview', 'አጠቃላይ')],
    ['eligibility', t('Eligibility', 'ብቁነት')],
    ['dates', t('Dates', 'ቀናት')],
    ['prepare', t('Requirements', 'መስፈርቶች')],
    ['tasks', t('Checklist', 'የሥራ ዝርዝር')],
    ...(!sample ? [['research', t('Research', 'ምርምር')]] : []),
    ['translate', t('Translation', 'ትርጉም')],
    ['evidence', t('Evidence', 'ምንጭ')],
  ]
  useEffect(() => {
    open(tabs.some(([key]) => key === category) ? category! : 'overview')
    setSelected(undefined)
    if (category === 'dates' && evidenceIndex && /^\d+$/.test(evidenceIndex)) {
      const fact = n.facts[Number(evidenceIndex)]
      if (fact && (fact.kind === 'date' || fact.kind === 'unclear')) select(fact)
    }
  }, [category, evidenceIndex])
  useEffect(() => {
    if (optimistic && optimistic.join() === n.checked.join()) checkNow(undefined)
  }, [optimistic, n.checked])
  function go(code: string) {
    open(code)
    setSelected(undefined)
    viewSource(false)
    panel.current?.scrollTo(0, 0)
    if (window.innerWidth <= 960) top.current?.scrollIntoView({ block: 'start' })
  }
  function select(f: Fact) {
    if (support(f, n) === 'missing') return
    setSelected(f)
    setPage(f.page)
    setTextMode(true)
    if (window.innerWidth <= 960)
      requestAnimationFrame(() =>
        document.querySelector('.evidence-panel')?.scrollIntoView({ block: 'center' }),
      )
  }
  function toggle(id: string, consent = false) {
    const list = optimistic || n.checked
    const checked = list.includes(id) ? list.filter((v) => v !== id) : [...list, id]
    if (sample) {
      void update({ ...n, checked })
      return
    }
    if (!saved && !consent) {
      confirmTask(id)
      return
    }
    checkNow(checked)
    void update({ ...n, checked }, true).then((ok) => {
      if (!ok) checkNow(undefined)
    })
    confirmTask(undefined)
  }
  function switchSource(source: boolean) {
    viewSource(source)
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start' }))
  }
  const clauses = (...kinds: Fact['kind'][]) => n.facts.filter((f) => kinds.includes(f.kind))
  const display = optimistic ? { ...n, checked: optimistic } : n
  const basic = { notice: n, select }
  const prep = clauses('eligibility', 'requirement')
  const saveLabel = t('Save offline', 'ያስቀምጡ')
  return (
    <div className="reader">
      <header className="reader-heading">
        <div className="reader-info">
          <a href={sample ? '#overview' : '#notices'}>
            <ArrowLeft />
            {sample ? t('Back to Overview', 'ወደ አጠቃላይ እይታ ይመለሱ') : t('My Notices', 'ማስታወቂያዎቼ')}
          </a>
          <h1>{n.title}</h1>
          <div className="doc-meta">
            <span>{categoryName(n.category, t)}</span>
            <span>{languageName(n.language, t)}</span>
            {sample ? (
              <b>{t('Fictional example', 'የተዘጋጀ ምሳሌ')}</b>
            ) : saved ? (
              <>
                <Saved />
                {account && (
                  <a className="record-sync" href="#settings">
                    {!link
                      ? t('Device only', 'በመሣሪያዎ ብቻ')
                      : link.issue
                        ? t('Review sync', 'ማመሳሰልን ያረጋግጡ')
                        : link.pending
                          ? t('Waiting to sync', 'ለማመሳሰል ይጠብቃል')
                          : link.backup
                            ? t('Synced with original', 'ከዋናው ፋይል ጋር ተመሳስሏል')
                            : t('Synced without original', 'ያለ ዋናው ፋይል ተመሳስሏል')}
                  </a>
                )}
              </>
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
                <Button disabled={saving} onClick={() => update(n, true)}>
                  <HardDriveDownload />
                  {saving ? t('Saving…', 'በማስቀመጥ ላይ…') : saveLabel}
                </Button>
              )}
              <Button
                variant="outline"
                size="icon"
                disabled={saving}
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
          {n.sourceKind === 'text' ? (
            t('Pasted text', 'የተለጠፈ ጽሑፍ')
          ) : (
            <>
              {t('Source', 'ምንጭ')} · {page}
            </>
          )}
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
            {tab === 'overview' && <OverviewPanel {...basic} go={go} />}
            {tab === 'eligibility' && (
              <EligibilityPanel {...basic} update={update} disabled={saving} saved={saved} />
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
                {!sample && clauses('date').length > 0 && (
                  <Button
                    variant="link"
                    onClick={() => {
                      const target = document.getElementById('notice-alerts')
                      target?.focus({ preventScroll: true })
                      target?.scrollIntoView({ block: 'start' })
                    }}
                  >
                    {t('Reminders and calendar', 'ማስታወሻዎችና የቀን መቁጠሪያ')}
                  </Button>
                )}
                {sample ? (
                  <NoticeTimeline {...basic} go={go} />
                ) : (
                  <NoticeAlerts {...basic} {...{ saved, update, saving, go }} />
                )}
              </section>
            )}
            {tab === 'prepare' && (
              <>
                <section>
                  <h2>{t('Eligibility and requirements', 'ብቁነትና መስፈርቶች')}</h2>
                  <Findings {...basic} items={prep} />
                  {clauses('restriction').length > 0 && (
                    <>
                      <h3 className="mt-5">{t('Restrictions', 'ክልከላዎች')}</h3>
                      <Findings {...basic} items={clauses('restriction')} />
                    </>
                  )}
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
                  saved={saved}
                  update={update}
                  go={go}
                  select={select}
                  toggle={toggle}
                  disabled={saving}
                />
                {saved && <StatusPicker notice={n} update={update} disabled={saving} />}
                {sample && (
                  <p className="subtle">
                    {t(
                      'Example progress resets when you reload or close this tab.',
                      'ገጹን ሲያድሱ ወይም ትሩን ሲዘጉ የምሳሌው ዝርዝር ዳግም ይጀምራል።',
                    )}
                  </p>
                )}
              </>
            )}
            {tab === 'research' && !sample && (
              <Research
                {...basic}
                save={update}
                saved={saved}
                disabled={saving}
                online={online}
                go={go}
              />
            )}
            {tab === 'translate' && (
              <TranslationPanel
                save={update}
                saved={saved}
                busy={saving}
                notice={n}
                page={page}
                setPage={(p) => {
                  setSelected(undefined)
                  setPage(p)
                }}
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
                {!!n.omitted && (
                  <p className="caution">
                    {t('Not found', 'አልተገኘም')} · {n.omitted}{' '}
                    {t(
                      'findings omitted because a matching source could not be verified.',
                      'የተዛመደ ምንጭ ያልተገኘላቸው ውጤቶች ተወግደዋል።',
                    )}
                  </p>
                )}
                <Findings {...basic} items={n.facts} />
              </section>
            )}
            {!sample && tab === 'overview' && <PassageSearch notice={n} select={select} />}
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
    </div>
  )
}
