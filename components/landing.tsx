'use client'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  ArrowDown,
  CirclePlay,
  Menu,
  Plus,
  Upload,
  X,
} from 'lucide-react'
import { Dialog } from './ui/dialog'
import { Button } from './ui/button'
import { Brand, ThemeToggle, LanguageSwitcher, useLanguage } from './common'
import { Demonstration, type SampleProgress } from './demonstration'

function focusSection(section: string) {
  const target = document.getElementById(section)
  if (!target || !target.matches('.landing main > section')) return
  target.focus({ preventScroll: true })
  target.scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
}
function revisit(section: string) {
  // Re-selecting a fragment doesn't fire a browser hashchange event.
  if (location.hash === '#home/' + section) requestAnimationFrame(() => focusSection(section))
}

function Masthead() {
  const { t } = useLanguage()
  const [menu, setMenu] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const links = [
    ['demo', t('Try the demo', 'ምሳሌውን ይሞክሩ')],
    ['story', t('Why I built it', 'ለምን እንደሠራሁት')],
    ['questions', t('FAQ', 'ተደጋጋሚ ጥያቄዎች')],
  ]
  const sections = links.map(([id, label]) => (
    <a
      key={id}
      href={'#home/' + id}
      onClick={() => {
        setMenu(false)
        revisit(id)
      }}
    >
      {label}
    </a>
  ))
  return (
    <header
      className="mast"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && menu) {
          setMenu(false)
          trigger.current?.focus()
        }
      }}
    >
      <div>
        <Brand />
        <nav className="mast-links" aria-label={t('On this page', 'በዚህ ገጽ ላይ')}>
          {sections}
        </nav>
        <div className="mast-tools">
          <ThemeToggle /> <LanguageSwitcher />
          <Button asChild variant="outline">
            <a href="#overview" aria-label={t('Open workspace', 'የሥራ ቦታዬ')}>
              <span className="workspace-wide">{t('Open workspace', 'የሥራ ቦታዬ')}</span>
              <span className="workspace-short">{t('Workspace', 'የሥራ ቦታዬ')}</span>
              <ArrowUpRight />
            </a>
          </Button>
          <Button
            className="mast-toggle"
            ref={trigger}
            variant="ghost"
            size="icon"
            aria-label={menu ? t('Close menu', 'ምናሌውን ዝጋ') : t('Open menu', 'ምናሌውን ይክፈቱ')}
            aria-controls="mobile-sections"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </Button>
        </div>
      </div>
      <nav id="mobile-sections" aria-label={t('On this page', 'በዚህ ገጽ ላይ')} hidden={!menu}>
        {sections}
      </nav>
    </header>
  )
}

function VideoDemo() {
  const { language, t } = useLanguage()
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const title = t('NoticeLens in 24 seconds', 'NoticeLens በ24 ሰከንዶች')
  return (
    <>
      <Button
        variant="ghost"
        className="watch-demo"
        aria-haspopup="dialog"
        onClick={() => {
          setFailed(false)
          setOpen(true)
        }}
      >
        <CirclePlay />
        {t('Watch demo', 'ማሳያውን ይመልከቱ')}
        <span>0:24</span>
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        close={t('Close', 'ዝጋ')}
        title={title}
        description={t(
          'Follow a sample scholarship notice from upload to offline reading.',
          'የትምህርት ዕድል ማስታወቂያን ከመጫን ጀምሮ ከመስመር ውጭ እስከ ማንበብ ድረስ ያሉትን ደረጃዎች ይመልከቱ።',
        )}
      >
        {failed ? (
          <div role="alert">
            {t(
              'Video unavailable. Check your connection or try the interactive demo.',
              'ቪዲዮውን መክፈት አልተቻለም። ግንኙነትዎን ያረጋግጡ ወይም ምሳሌውን ይሞክሩ።',
            )}
            <div>
              <Button asChild variant="link">
                <a
                  href="#home/demo"
                  onClick={() => {
                    setOpen(false)
                    revisit('demo')
                  }}
                >
                  {t('Try the demo', 'ምሳሌውን ይሞክሩ')}
                </a>
              </Button>
            </div>
          </div>
        ) : (
          <video
            className="demo-video"
            controls
            playsInline
            autoPlay
            preload="metadata"
            aria-label={title}
            src="/noticelens-demo.mp4"
            onError={() => setFailed(true)}
          >
            <track kind="captions" label="English" srcLang="en" src="/demo-en.vtt" />
            <track
              kind="subtitles"
              label="አማርኛ"
              srcLang="am"
              src="/demo-am.vtt"
              default={language === 'am'}
            />
          </video>
        )}
        <p className="sr-only">
          {t(
            'Choose the sample PDF and select Read document. In Dates, select 15 March 2027 to check the highlighted deadline on page 1. Save offline, tick the transcript task in Checklist, then find the notice in Saved Offline without internet.',
            'የምሳሌውን PDF ይምረጡና ይክፈቱ። በቀናት ክፍል 15 March 2027 የሚለውን ይጫኑና በገጽ 1 ላይ የተለየውን ቀነ ገደብ ያረጋግጡ። ሰነዱን ያስቀምጡ። በተግባር ዝርዝሩ ላይ የውጤት ማስረጃውን እንዳስረከቡ ምልክት ያድርጉ። ሰነዱን ከመስመር ውጭ ከተቀመጡት መካከል ያግኙ።',
          )}
        </p>
      </Dialog>
    </>
  )
}

function Hero() {
  const { t } = useLanguage()
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-intro">
        {t('Built for students in Ethiopia', 'በኢትዮጵያ ለሚማሩ ተማሪዎች የተዘጋጀ')}
      </div>
      <h1 id="hero-title">
        {t('Understand every', 'እያንዳንዱን ጠቃሚ')} <br />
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
        <Button asChild size="lg" variant="outline">
          <a href="#home/demo" onClick={() => revisit('demo')}>
            {t('See how it works', 'አሠራሩን ይመልከቱ')}
            <ArrowDown />
          </a>
        </Button>
      </div>
      <VideoDemo />
    </section>
  )
}

function Story() {
  const { t } = useLanguage()
  return (
    <section id="story" className="maker-story" tabIndex={-1} aria-labelledby="story-title">
      <img
        src="/student-reading.webp"
        width={1044}
        height={696}
        alt=""
        loading="lazy"
        decoding="async"
      />
      <div>
        <p className="section-label">{t('Why I built NoticeLens', 'NoticeLensን ለምን ሠራሁት')}</p>
        <h2 id="story-title">
          {t('I missed deadlines', 'የመጨረሻ ቀናትን ያሳለፍኩት')}{' '}
          <em>{t('buried in announcements.', 'በማስታወቂያዎች ውስጥ ተደብቀው ስለነበር ነው።')}</em>
        </h2>
        <p>
          {t(
            'Sometimes the most important part of a scholarship notice is a single sentence on the last page. I built NoticeLens for the AIGEN Hackathon 2026 because I wanted a way to find that sentence and check it for myself.',
            'አንዳንድ ጊዜ በትምህርት ዕድል ማስታወቂያ ውስጥ እጅግ ወሳኙ መረጃ በመጨረሻው ገጽ ላይ ባለ አንድ ዓረፍተ ነገር ይገኛል። ያንን ዓረፍተ ነገር በቀላሉ አግኝቼ ራሴ ማረጋገጥ ስለፈለግኩ ለAIGEN Hackathon 2026 NoticeLensን ሠራሁ።',
          )}
        </p>
        <p>
          {t(
            'For students in Ethiopia, that notice might be a PDF in English or a photo of a handout in Amharic. Either way, you can check the date, see what to bring and save your checklist for when you’re offline.',
            'በኢትዮጵያ ለሚማሩ ተማሪዎች ማስታወቂያው በእንግሊዝኛ የተጻፈ PDF ወይም በአማርኛ የታተመ ወረቀት ፎቶ ሊሆን ይችላል። በሁለቱም ሁኔታዎች ቀኑን ማረጋገጥ፣ የሚያስፈልጉ ሰነዶችን ማየትና የሥራ ዝርዝርዎን ያለ በይነመረብ ለመጠቀም ማስቀመጥ ይችላሉ።',
          )}
        </p>
        <a className="story-link" href="#notice/example/dates">
          {t('Find the deadline in the example', 'በምሳሌው ውስጥ የመጨረሻውን ቀን ይመልከቱ')}
          <ArrowUpRight />
        </a>
      </div>
    </section>
  )
}

function Questions() {
  const { t } = useLanguage()
  const questions = [
    [
      t('Can I paste a screenshot?', 'የማያ ገጽ ምስል መለጠፍ እችላለሁ?'),
      t(
        'Yes. Open New Analysis and paste a screenshot with Ctrl+V or Cmd+V, or choose a PDF, JPG or PNG up to 12 MB. For a clearer result, crop photos to the text and check the preview before you read.',
        'አዎ። አዲስ ትንታኔን ይክፈቱና በCtrl+V ወይም በCmd+V ምስሉን ይለጥፉ። እስከ 12 ሜባ የሆነ PDF፣ JPG ወይም PNG ፋይልም መምረጥ ይችላሉ። ለተሻለ ውጤት የጽሑፉን ክፍል ብቻ ቆርጠው ቅድመ ዕይታውን ያረጋግጡ።',
      ),
    ],
    [
      t('Do I need an account or a Gemini key?', 'መለያ ወይም የGemini ቁልፍ ያስፈልገኛል?'),
      t(
        'You can read notices, find dates and use checklists without either. AI explanations, translations and questions use Gemini online. If the server has no key, you can test a personal key in Settings. It clears when you reload or close the tab.',
        'ማስታወቂያዎችን ለማንበብ፣ ቀናትን ለማግኘትና የሥራ ዝርዝር ለመጠቀም ሁለቱም አያስፈልጉም። የAI ማብራሪያ፣ ትርጉምና ጥያቄ በበይነመረብ በGemini ይሠራሉ። አገልጋዩ ቁልፍ ከሌለው በቅንብሮች ውስጥ የግል ቁልፍ መፈተሽ ይችላሉ። ገጹን ሲያድሱ ወይም ትሩን ሲዘጉ ይጠፋል።',
      ),
    ],
    [
      t('What leaves my device?', 'ከመሣሪያዬ የሚወጣው ምን መረጃ ነው?'),
      t(
        'Your file stays on your device. NoticeLens reads the text locally. If you approve an AI request, the text described in the confirmation goes through the NoticeLens server to Google Gemini. Optional background alerts share your browser’s push address and alert times with the scheduler on Vercel. Avoid sending confidential information.',
        'ዋናው ፋይል በመሣሪያዎ ላይ ይቀራል። NoticeLens ጽሑፉን በመሣሪያዎ ላይ ያነባል። የAI ጥያቄን ካጸደቁ በማረጋገጫው ላይ የተጠቀሰው ጽሑፍ በNoticeLens አገልጋይ በኩል ወደ Google Gemini ይላካል። የዳራ ማሳወቂያ ካበሩ የአሳሹ የማሳወቂያ አድራሻና ሰዓቶች በVercel ላይ ወዳለው አገልግሎት ይላካሉ። ሚስጥራዊ መረጃ አይላኩ።',
      ),
    ],
    [
      t('How do I check a date or requirement?', 'ቀን ወይም መስፈርት እንዴት አረጋግጣለሁ?'),
      t(
        'Select a finding to see the source sentence and page. Switch to Original to compare it with the file. Scans and translations can contain mistakes, so double-check dates, calendars and names before applying.',
        'ውጤቱን ሲመርጡ ዓረፍተ ነገሩንና የገጹን ቁጥር ያያሉ። ከፋይሉ ጋር ለማነጻጸር ወደ ዋናው ሰነድ ይቀይሩ። ከምስል በተነበበ ጽሑፍና በትርጉም ስህተት ሊኖር ስለሚችል ከማመልከትዎ በፊት ቀናትን፣ የዘመን አቆጣጠርንና ስሞችን ያረጋግጡ።',
      ),
    ],
    [
      t('Can I get a reminder before a deadline?', 'ከቀነ ገደቡ በፊት ማስታወሻ ማግኘት እችላለሁ?'),
      t(
        'Yes. Save a notice with a clear deadline, then choose the days and local time in Settings. The bell works offline and catches up when you reopen NoticeLens. For alerts while the app is closed, turn on online background alerts or import reminders into your calendar.',
        'አዎ። ግልጽ ቀነ ገደብ ያለውን ማስታወቂያ ያስቀምጡ። በቅንብሮች ውስጥ ቀኖችንና ሰዓትን ይምረጡ። ደወሉ ያለ በይነመረብ ይሰራል። መተግበሪያውን ሲከፍቱ ያመለጡዎትን ያሳያል። ሲዘጋ ደግሞ በበይነመረብ የዳራ ማሳወቂያዎችን ያብሩ ወይም ማስታወሻዎቹን ወደ ቀን መቁጠሪያ ያስገቡ።',
      ),
    ],
    [
      t('What can I do offline?', 'ያለ በይነመረብ ምን ማድረግ እችላለሁ?'),
      t(
        'Choose Save offline and wait for the offline-ready indicator. You can reopen saved notices, search them, check sources, read past translations and update tasks in the same browser. New AI requests and the first download of scan languages need internet.',
        'አስቀምጥን ይምረጡና ያለ በይነመረብ ለመሥራት ዝግጁ እስኪሆን ይጠብቁ። በዚሁ አሳሽ የተቀመጡ ሰነዶችን መክፈትና መፈለግ፣ ምንጮችን ማረጋገጥ፣ የቀድሞ ትርጉሞችን ማንበብና የሥራ ዝርዝርዎን ማዘመን ይችላሉ። አዲስ የAI ጥያቄና የቋንቋ ፋይሎችን ለመጀመሪያ ጊዜ ማውረድ በይነመረብ ይፈልጋሉ።',
      ),
    ],
  ]
  return (
    <section
      id="questions"
      className="landing-questions"
      tabIndex={-1}
      aria-labelledby="questions-title"
    >
      <div>
        <h2 id="questions-title">{t('Before you start', 'ከመጀመርዎ በፊት')}</h2>
        <Button asChild>
          <a href="#new">
            {t('Read your own notice', 'ማስታወቂያዎን ያንብቡ')}
            <ArrowRight />
          </a>
        </Button>
      </div>
      <div>
        {questions.map(([question, answer], i) => (
          <details key={i}>
            <summary>
              {question}
              <Plus aria-hidden="true" />
            </summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

export function Landing({ section, ...progress }: SampleProgress & { section?: string }) {
  const { t } = useLanguage()
  useEffect(() => {
    if (section) focusSection(section)
  }, [section])
  return (
    <div className="landing" id="home">
      <Masthead />
      <main id="main" tabIndex={-1}>
        <Hero />
        <Demonstration {...progress} />
        <Story />
        <Questions />
      </main>
      <footer className="landing-footer">
        <Brand />
        <span>{t("Don't just read a document. Understand it.", 'ሰነዱን ከማንበብ አልፈው ትርጉሙን ይረዱ።')}</span>
        <a className="back-top" href="#home">
          {t('Back to top', 'ወደ ላይ ተመለስ')}
          <ArrowUp />
        </a>
      </footer>
    </div>
  )
}
