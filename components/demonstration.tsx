'use client'
import { Fragment, useRef, useState, type KeyboardEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  FileText,
  Files,
  GraduationCap,
  Languages,
  ListChecks,
  ScanText,
} from 'lucide-react'
import { example } from '@/lib/example'
import { keyOf, tasksOf, type Fact, type T } from '@/lib/types'
import { SamplePaper, useLanguage } from './common'

export type SampleProgress = { checked: string[]; onCheck: (checked: string[]) => void }

const details = example.facts.filter(
  (f) => f.kind === 'date' || f.kind === 'eligibility' || f.kind === 'document',
)
const tasks = tasksOf(example)
const required = tasks.filter((f) => !f.optional)
const parallelText = example.translations.find((p) => p.page === 1)!
const source = parallelText.original.split('\n\n')
const translated = parallelText.translated.split('\n\n')
const modes = ['overview', 'tasks', 'translate'] as const
type Mode = (typeof modes)[number]

function describe(f: Fact, t: T) {
  if (f.kind === 'date')
    return {
      icon: CalendarDays,
      label: t('Application deadline', 'የማመልከቻ መጨረሻ ቀን'),
      value: t(f.value, '15 ማርች 2027 እ.ኤ.አ.'),
    }
  if (f.kind === 'eligibility')
    return {
      icon: GraduationCap,
      label: t('Eligibility', 'የብቁነት መስፈርት'),
      value: t(
        'Full-time Ethiopian undergraduates with a GPA of 3.5 or higher',
        'የሙሉ ጊዜ የመጀመሪያ ዲግሪ ተማሪ የሆኑና 3.5 ወይም ከዚያ በላይ ውጤት ያላቸው ኢትዮጵያውያን',
      ),
    }
  if (f.optional)
    return {
      icon: FileText,
      label: t('Optional', 'አማራጭ'),
      value: t('Personal statement', 'የግል መግለጫ'),
    }
  return {
    icon: Files,
    label: t('Required documents', 'የሚያስፈልጉ ሰነዶች'),
    value: t('Academic transcript and one recommendation letter', 'የውጤት መግለጫ እና አንድ የምስክር ደብዳቤ'),
  }
}

function taskName(f: Fact, t: T) {
  if (f.optional) return t('Add a personal statement', 'የግል መግለጫ ያክሉ')
  if (f.kind === 'instruction')
    return t(
      'Deliver the application to student affairs by 15 March 2027',
      'እስከ 15 ማርች 2027 እ.ኤ.አ. ድረስ ማመልከቻውን ለተማሪዎች ጉዳይ ቢሮ ያድርሱ',
    )
  return t(
    'Prepare an academic transcript and one recommendation letter',
    'የውጤት መግለጫና አንድ የምስክር ደብዳቤ ያዘጋጁ',
  )
}

export function Demonstration({ checked, onCheck }: SampleProgress) {
  const { t } = useLanguage()
  const [mode, show] = useState<Mode>('overview')
  const [selected, select] = useState(0)
  const [expanded, expand] = useState(false)
  const tabs = useRef<HTMLDivElement>(null)
  const fact = details[selected]
  const labels = {
    overview: t('Highlights', 'ዋና ነጥቦች'),
    tasks: t('Checklist', 'የሥራ ዝርዝር'),
    translate: t('Translation', 'ትርጉም'),
  }
  const icons = { overview: ScanText, tasks: ListChecks, translate: Languages }
  const done = required.filter((task) => checked.includes(keyOf(task))).length
  function activate(next: Mode) {
    if (next === 'tasks' && !tasks.some((task) => keyOf(task) === keyOf(fact)))
      select(details.findIndex((item) => keyOf(item) === keyOf(tasks[0])))
    show(next)
  }
  function move(e: KeyboardEvent<HTMLButtonElement>) {
    const index = modes.indexOf(mode)
    const keys: Record<string, number> = {
      ArrowLeft: (index + modes.length - 1) % modes.length,
      ArrowRight: (index + 1) % modes.length,
      Home: 0,
      End: modes.length - 1,
    }
    const next = keys[e.key]
    if (next === undefined) return
    e.preventDefault()
    activate(modes[next])
    tabs.current?.querySelectorAll('button')[next].focus()
  }
  function choosePassage(index: number) {
    select(index)
    if (mode === 'tasks') show('overview')
    // The small-screen paper sits below the results.
    if (matchMedia('(max-width: 760px)').matches) {
      requestAnimationFrame(() => {
        const target = document.querySelector<HTMLElement>(
          '#demo .demo-row[aria-pressed=true], #demo .passage-picker button',
        )
        target?.focus({ preventScroll: true })
        target?.scrollIntoView({
          block: 'center',
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        })
      })
    }
  }
  function chooseDetail(index: number) {
    select(index)
    if (matchMedia('(max-width: 760px)').matches) {
      requestAnimationFrame(() =>
        document.getElementById('demo-citation')?.scrollIntoView({
          block: 'nearest',
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        }),
      )
    }
  }
  function toggle(task: Fact) {
    const key = keyOf(task)
    onCheck(checked.includes(key) ? checked.filter((item) => item !== key) : [...checked, key])
    select(details.findIndex((item) => keyOf(item) === key))
  }
  const citation = (
    <div className="demo-citation" id="demo-citation">
      <strong>{t('Source · Page 1', 'ምንጭ · ገጽ 1')}</strong>
      <blockquote lang="en">{fact.quote}</blockquote>
    </div>
  )
  return (
    <section
      className="demo"
      tabIndex={-1}
      id="demo"
      aria-label={t('Interactive scholarship example', 'የትምህርት ዕድል ምሳሌ')}
    >
      <div className="demo-analysis">
        <div
          className="demo-tabs"
          ref={tabs}
          role="tablist"
          aria-label={t('Try NoticeLens', 'NoticeLensን ይሞክሩ')}
        >
          {modes.map((name) => {
            const Icon = icons[name]
            return (
              <button
                type="button"
                key={name}
                role="tab"
                id={'demo-tab-' + name}
                tabIndex={mode === name ? 0 : -1}
                aria-selected={mode === name}
                aria-controls="demo-results"
                onClick={() => activate(name)}
                onKeyDown={move}
              >
                <Icon />
                {labels[name]}
              </button>
            )
          })}
        </div>
        <div
          className="demo-rows"
          id="demo-results"
          role="tabpanel"
          aria-labelledby={'demo-tab-' + mode}
        >
          <p className="mobile-example">
            {t('Fictional scholarship example', 'የተዘጋጀ የትምህርት ዕድል ምሳሌ')}
          </p>
          {mode === 'overview' ? (
            <>
              <h2>{t('What matters most', 'ዋና ዋና ነጥቦች')}</h2>
              <p className="demo-tip">
                {t(
                  'Select a detail or a sentence to see how they match.',
                  'ተዛማጅ ዓረፍተ ነገሩን ወይም መረጃውን ለማየት አንዱን ይምረጡ።',
                )}
              </p>
              {details.map((item, i) => {
                const { icon: Icon, label, value } = describe(item, t)
                return (
                  <Fragment key={keyOf(item)}>
                    <button
                      type="button"
                      aria-describedby={selected === i ? 'demo-citation' : undefined}
                      className="demo-row"
                      aria-pressed={selected === i}
                      onClick={() => chooseDetail(i)}
                    >
                      <span className="row-icon">
                        <Icon />
                      </span>
                      <span>
                        <b>{label}</b>
                        <span>{value}</span>
                      </span>
                      <ChevronRight />
                    </button>
                    {selected === i && citation}
                  </Fragment>
                )
              })}
            </>
          ) : mode === 'tasks' ? (
            <>
              <h2>{t('What to prepare', 'የሚዘጋጁ ነገሮች')}</h2>
              <div className="task-count" role="status">
                <span>
                  {t(
                    done + ' of ' + required.length + ' required steps complete',
                    'ከ' + required.length + ' አስፈላጊ ተግባራት ' + done + ' ተጠናቀዋል',
                  )}
                </span>
                <progress aria-hidden="true" value={done} max={required.length} />
              </div>
              {tasks.map((task) => {
                const id = keyOf(task)
                const complete = checked.includes(id)
                return (
                  <label className="demo-task" key={id}>
                    <input type="checkbox" checked={complete} onChange={() => toggle(task)} />
                    <span>
                      <b>{task.optional ? t('Optional', 'አማራጭ') : t('Required', 'አስፈላጊ')}</b>
                      <span>{taskName(task, t)}</span>
                    </span>
                  </label>
                )
              })}
            </>
          ) : (
            <>
              <h2>{t('Read it in Amharic', 'በአማርኛ ያንብቡ')}</h2>
              <div className="passage-picker">
                <button
                  type="button"
                  aria-label={t('Previous passage', 'ያለፈው ዓረፍተ ነገር')}
                  onClick={() => select((selected + details.length - 1) % details.length)}
                >
                  <ArrowLeft />
                </button>
                <span>
                  {describe(fact, t).label} · {selected + 1}/{details.length}
                </span>
                <button
                  type="button"
                  aria-label={t('Next passage', 'ቀጣዩ ዓረፍተ ነገር')}
                  onClick={() => select((selected + 1) % details.length)}
                >
                  <ArrowRight />
                </button>
              </div>
              <div className="passage-pair" aria-live="polite" aria-atomic="true">
                <div lang="en">
                  <h3>{t('English', 'እንግሊዝኛ')}</h3>
                  <p>{fact.quote}</p>
                </div>
                <div lang="am">
                  <h3>አማርኛ</h3>
                  <p>{translated[source.indexOf(fact.quote)]}</p>
                </div>
              </div>
            </>
          )}
          {mode === 'tasks' && citation}
        </div>
        <div className="demo-footer">
          <span>{t('Source · Page 1', 'ምንጭ · ገጽ 1')}</span>
          <a href={mode === 'overview' ? '#notice/example' : '#notice/example/' + mode}>
            <BookOpen />
            {t('Open in reader', 'በአንባቢው ይክፈቱ')}
            <ArrowUpRight />
          </a>
        </div>
      </div>
      <div className="demo-source">
        <div className="demo-bar">
          <h2>
            <FileText />
            {t('Original document', 'ዋናው ሰነድ')}
          </h2>
          <small>{t('Fictional example', 'የተዘጋጀ ምሳሌ')}</small>
        </div>
        <button
          type="button"
          className="source-toggle"
          aria-expanded={expanded}
          aria-controls="demo-paper"
          onClick={() => expand(!expanded)}
        >
          <FileText />
          {expanded
            ? t('Hide original document', 'ዋናውን ሰነድ ደብቅ')
            : t('View original document', 'ዋናውን ሰነድ ይመልከቱ')}
          <ChevronDown />
        </button>
        <div id="demo-paper" className="paper-wrap" data-visible={expanded}>
          <SamplePaper highlight={fact.quote} passages={details} onSelect={choosePassage} />
        </div>
      </div>
    </section>
  )
}
