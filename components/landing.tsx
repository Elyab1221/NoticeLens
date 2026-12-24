'use client'
import { useState } from 'react'
import {
  ArrowUpRight,
  ArrowRight,
  Upload,
  FileText,
  CalendarDays,
  GraduationCap,
  Files,
  CirclePlay,
  ScanText,
  ChevronRight,
  Check,
  BookOpen,
  FileCheck2,
} from 'lucide-react'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { Brand, LanguageSwitcher, SamplePaper, useLanguage } from './common'
import { example } from '@/lib/example'

function Demonstration() {
  const { t } = useLanguage()
  const [index, choose] = useState(0)
  const rows = [
    [
      CalendarDays,
      t('Application deadline', 'የማመልከቻ መጨረሻ ቀን'),
      t('15 March 2027', '15 March 2027'),
    ],
    [
      GraduationCap,
      t('Eligibility', 'የብቁነት መስፈርት'),
      t(
        'Full-time Ethiopian undergraduates with a GPA of 3.5 or higher',
        'የሙሉ ጊዜ ተማሪ የሆኑ ኢትዮጵያውያን፣ 3.5 ወይም ከዚያ በላይ ውጤት ያላቸው',
      ),
    ],
    [
      Files,
      t('Required documents', 'የሚያስፈልጉ ሰነዶች'),
      t('Academic transcript and one recommendation letter', 'የውጤት መግለጫ እና አንድ የምስክር ደብዳቤ'),
    ],
  ] as const
  return (
    <section className="demo" aria-label={t('Example analysis', 'የትንታኔ ምሳሌ')}>
      <div className="demo-source">
        <div className="demo-bar">
          <h2>
            <FileText />
            {t('Original document', 'ዋናው ሰነድ')}
          </h2>
          <small>{t('Example', 'ምሳሌ')}</small>
        </div>
        <div className="paper-wrap">
          <SamplePaper highlight={example.facts[index].quote} />
        </div>
      </div>
      <div className="demo-analysis">
        <div className="demo-bar">
          <h2>
            <ScanText />
            {t('NoticeLens analysis', 'የNoticeLens ትንታኔ')}
          </h2>
          <a href="#notice/example">
            {t('Open example', 'ምሳሌ ይክፈቱ')}
            <ArrowUpRight />
          </a>
        </div>
        <div className="demo-rows">
          <h3 className="display">{t('What matters most', 'ዋና ዋና ነጥቦች')}</h3>
          {rows.map(([Icon, label, value], i) => (
            <button
              type="button"
              key={label}
              aria-pressed={index === i}
              onClick={() => choose(i)}
              title={t('Highlight the source sentence', 'የምንጩን ዓረፍተ ነገር ያሳዩ')}
              className="demo-row"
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
          ))}
          <p className="demo-tip">
            <Check />
            {t('Select a finding to see its source on page 1.', 'ምንጩን በገጽ 1 ላይ ለማየት ውጤቱን ይምረጡ።')}
          </p>
          <blockquote className="mobile-quote" lang="en">
            {example.facts[index].quote}
          </blockquote>
        </div>
      </div>
    </section>
  )
}
export function Landing() {
  const { t } = useLanguage()
  const [help, show] = useState(false)
  return (
    <div className="landing">
      <header className="mast">
        <div>
          <Brand />
          <nav>
            <LanguageSwitcher />
            <Button asChild variant="outline">
              <a href="#overview">
                {t('Open workspace', 'የሥራ ቦታዬ')}
                <ArrowUpRight />
              </a>
            </Button>
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <section className="hero">
          <h1>
            {t('Understand every', 'እያንዳንዱን ጠቃሚ')}
            <br />
            <em>{t('important notice.', 'ማስታወቂያ ይረዱ።')}</em>
          </h1>
          <p>
            {t(
              'Turn complicated announcements, scholarship instructions, and application documents into clear explanations and actionable steps.',
              'ውስብስብ ማስታወቂያዎችን፣ የትምህርት ዕድል መመሪያዎችንና የማመልከቻ ሰነዶችን ወደ ግልጽ ማብራሪያና ተግባራዊ እርምጃዎች ይቀይሩ።',
            )}
          </p>
          <div className="actions">
            <Button asChild size="lg">
              <a href="#new">
                <Upload />
                {t('Analyze a document', 'ሰነድ ይተንትኑ')}
              </a>
            </Button>
            <Button size="lg" variant="outline" onClick={() => show(true)}>
              <CirclePlay />
              {t('See how it works', 'አሠራሩን ይመልከቱ')}
            </Button>
          </div>
        </section>
        <Demonstration />
      </main>
      <footer className="landing-footer">
        <Brand />
        <span>{t("Don't just read a document. Understand it.", 'ሰነዱን ከማንበብ አልፈው ትርጉሙን ይረዱ።')}</span>
      </footer>
      <Dialog
        open={help}
        onClose={() => show(false)}
        title={t('How NoticeLens works', 'NoticeLens እንዴት ይሠራል?')}
        description={t(
          'Try the sample scholarship notice, or start with your own document.',
          'የትምህርት ዕድሉን ምሳሌ ይሞክሩ ወይም በራስዎ ሰነድ ይጀምሩ።',
        )}
        close={t('Close', 'ዝጋ')}
      >
        <ol className="steps">
          <li>
            <Upload />
            {t(
              'Choose a PDF or photo. Text is extracted on this device.',
              'ፒዲኤፍ ወይም ፎቶ ይምረጡ። ጽሑፉ በዚህ መሣሪያ ይነበባል።',
            )}
          </li>
          <li>
            <BookOpen />
            {t(
              'Review the text. Only send it to Gemini if you want AI explanations or translation.',
              'ጽሑፉን ያረጋግጡ። የAI ማብራሪያ ወይም ትርጉም ሲፈልጉ ብቻ ወደ Gemini ይላኩ።',
            )}
          </li>
          <li>
            <FileCheck2 />
            {t(
              'Check each finding against its source. Save the notice to keep your checklist available offline.',
              'ውጤቱን ከምንጩ ጋር ያረጋግጡ። ያለ በይነመረብ ለመጠቀም ያስቀምጡ።',
            )}
          </li>
        </ol>
        <Button asChild>
          <a href="#notice/example" onClick={() => show(false)}>
            {t('Explore the example', 'ምሳሌውን ይመልከቱ')}
            <ArrowRight />
          </a>
        </Button>
      </Dialog>
    </div>
  )
}
