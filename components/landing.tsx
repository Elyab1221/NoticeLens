'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  CalendarClock,
  Repeat2,
  AlarmClock,
  MessageSquareText,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  ArrowDown,
  Captions,
  CirclePlay,
  LoaderCircle,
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

function Masthead({ accountEntry }: { accountEntry: ReactNode }) {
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
          {accountEntry}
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
        {accountEntry}
      </nav>
    </header>
  )
}

function DemoPlayer({ title, onError }: { title: string; onError: () => void }) {
  const { language, t } = useLanguage()
  const video = useRef<HTMLVideoElement>(null)
  const [buffering, setBuffering] = useState(true)
  const [caption, setCaption] = useState('')
  const [unavailable, setUnavailable] = useState<string[]>([])
  const choices = [
    { code: '', label: t('Off', 'ዝግ') },
    { code: 'en', label: 'English' },
    { code: 'am', label: 'አማርኛ' },
  ]

  useEffect(() => {
    const player = video.current!
    // Watch demo is a play request. Native autoplay can wait for the entire
    // clip on slow connections. Keep the native Play control if playback is blocked.
    void player.play().catch(() => {
      if (player.isConnected && player.paused) setBuffering(false)
    })

    // The native player can change tracks too, including in fullscreen.
    const tracks = player.textTracks
    const sources = Array.from(player.querySelectorAll('track'))
    const sync = () => {
      const failed = sources.filter((source) => source.readyState === HTMLTrackElement.ERROR)
      for (const { track } of failed) {
        if (track.mode !== 'disabled') track.mode = 'disabled'
      }
      setUnavailable(failed.map((source) => source.track.language))
      setCaption(Array.from(tracks).find((track) => track.mode === 'showing')?.language ?? '')
    }
    sync()
    tracks.addEventListener('change', sync)
    // A track's load error doesn't bubble. Keep playback available if a VTT fails.
    player.addEventListener('error', sync, true)
    return () => {
      tracks.removeEventListener('change', sync)
      player.removeEventListener('error', sync, true)
    }
  }, [])

  function selectCaption(code: string) {
    for (const track of Array.from(video.current!.textTracks)) {
      track.mode = track.language === code ? 'showing' : 'disabled'
    }
  }

  return (
    <>
      <div className="demo-player">
        <video
          ref={video}
          className="demo-video"
          controls
          playsInline
          preload="metadata"
          aria-label={title}
          src="/noticelens-demo.mp4?v=105"
          onWaiting={() => setBuffering(true)}
          onLoadedData={() => setBuffering(false)}
          onCanPlay={() => setBuffering(false)}
          onPlaying={() => setBuffering(false)}
          onError={(event) => {
            if (event.target === event.currentTarget) onError()
          }}
        >
          <track
            kind="captions"
            label={t('English', 'እንግሊዝኛ')}
            srcLang="en"
            src={process.env.NEXT_PUBLIC_DEMO_EN}
          />
          <track
            kind="subtitles"
            label="አማርኛ"
            srcLang="am"
            src={process.env.NEXT_PUBLIC_DEMO_AM}
            default={language === 'am'}
          />
        </video>
        {buffering && (
          <div className="demo-buffer" role="status">
            <LoaderCircle aria-hidden="true" />
            <span className="sr-only">{t('Loading demo…', 'ማሳያውን በመጫን ላይ…')}</span>
          </div>
        )}
      </div>
      <div className="demo-captions" role="group" aria-label={t('Captions', 'የጽሑፍ መግለጫ')}>
        <span aria-hidden="true">
          <Captions /> {t('Captions', 'የጽሑፍ መግለጫ')}
        </span>
        <div>
          {choices.map(({ code, label }) => (
            <Button
              key={code}
              size="sm"
              variant={caption === code ? 'default' : 'ghost'}
              lang={code || language}
              aria-pressed={caption === code}
              disabled={unavailable.includes(code)}
              onClick={() => selectCaption(code)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      {unavailable.length > 0 && !caption && (
        <p role="status">
          {t(
            'Could not load the selected captions. Reopen the video to retry.',
            'የመረጡትን የጽሑፍ መግለጫ መጫን አልተቻለም። እንደገና ለመሞከር ቪዲዮውን ዘግተው ይክፈቱ።',
          )}
        </p>
      )}
    </>
  )
}

function VideoDemo() {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const title = t('NoticeLens demo', 'የNoticeLens ማሳያ')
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
        <span>1:45</span>
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        close={t('Close', 'ዝጋ')}
        title={title}
        description={t(
          'See how to verify a deadline, build a checklist and set a reminder.',
          'ቀነ ገደብ እንዴት ማረጋገጥ፣ የተግባር ዝርዝር ማዘጋጀትና ማስታወሻ መፍጠር እንደሚችሉ ይመልከቱ።',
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
          <DemoPlayer title={title} onError={() => setFailed(true)} />
        )}
        <p className="sr-only">
          {t(
            'Try the scholarship example, check dates against the original and read translations. Use New Analysis to read a file or screenshot, then use Planner to create reminders and export calendar events. Saved notices work offline.',
            'የትምህርት ዕድል ምሳሌውን ይሞክሩ፣ ቀናትን ያረጋግጡና ትርጉሙን ያንብቡ። በአዲስ ትንታኔ ሰነድ ያንብቡ። በዕቅድ ውስጥ ማስታወሻ ይፍጠሩና ወደ ቀን መቁጠሪያ ይላኩ። የተቀመጡ ሰነዶችን ያለ በይነመረብ ያንብቡ።',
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
          'Check scholarship requirements, plan your application and track deadlines. Turn messages and screenshots into reminders.',
          'የትምህርት ዕድል መስፈርቶችን ያረጋግጡ፣ ማመልከቻዎን ያቅዱ እና ቀነ ገደቦችን ይከታተሉ። መልዕክቶችንና የማያ ምስሎችን ወደ ማስታወሻ ይቀይሩ።',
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
      <div className="hero-tools">
        <VideoDemo />
        <a className="btn ghost" href="#planner">
          <CalendarClock />
          {t('Plan a reminder', 'ማስታወሻ ያቅዱ')}
        </a>
      </div>
    </section>
  )
}

function PlannerDemo() {
  const { t } = useLanguage()
  const [choice, choose] = useState(0)
  const samples = [
    [
      t('Bill', 'ክፍያ'),
      t(
        'Your internet bill is due on the 15th of every month at 6 pm.',
        'የበይነመረብ ክፍያዎ በየወሩ በ15ኛው ቀን 18:00 ላይ ነው።',
      ),
      t('Internet bill', 'የበይነመረብ ክፍያ'),
      t('Monthly on the 15th', 'በየወሩ በ15ኛው ቀን'),
      t('1 day before', 'ከ1 ቀን በፊት'),
      '18:00',
    ],
    [
      t('Renewal', 'እድሳት'),
      t(
        'Renew your library card every year on 2 September at 9 am.',
        'የቤተ መጻሕፍት ካርድዎን በየዓመቱ 2 September 09:00 ያድሱ።',
      ),
      t('Library card', 'የቤተ መጻሕፍት ካርድ'),
      t('Yearly on 2 September', 'በየዓመቱ 2 September'),
      t('1 week before', 'ከ1 ሳምንት በፊት'),
      '09:00',
    ],
    [
      t('Booking', 'ቀጠሮ'),
      t('Your study room is booked for 8 June at 2 pm.', 'የጥናት ክፍሉ ለ8 June 14:00 ተይዟል።'),
      t('Study room', 'የጥናት ክፍል'),
      t('Once on 8 June', 'አንድ ጊዜ 8 June'),
      t('1 hour before', 'ከ1 ሰዓት በፊት'),
      '14:00',
    ],
  ]
  const [, message, name, repeat, alert, time] = samples[choice]
  return (
    <section className="plan-story">
      <div>
        <p className="section-label">{t('Personal planner', 'የግል ዕቅድ')}</p>
        <h2>{t('From a message to a reminder.', 'ከመልዕክት ወደ ማስታወሻ።')}</h2>
        <p>
          {t(
            'Paste a WhatsApp or Telegram message, or choose a photo or screenshot. Review the draft, set an early alert and save it on this device or export it to your calendar.',
            'የWhatsApp ወይም Telegram መልዕክት ይለጥፉ፣ ፎቶ ወይም የማያ ምስል ይምረጡ። ረቂቁን ያረጋግጡ፣ ቅድመ ማሳወቂያ ያቅዱ፣ በመሣሪያው ያስቀምጡ ወይም ወደ ቀን መቁጠሪያዎ ይላኩ።',
          )}
        </p>
        <Button asChild>
          <a href="#planner">
            {t('Open planner', 'ዕቅድ ይክፈቱ')}
            <ArrowRight />
          </a>
        </Button>
      </div>
      <div className="plan-example">
        <div
          className="plan-options"
          role="group"
          aria-label={t('Example reminders', 'የማስታወሻ ምሳሌዎች')}
        >
          {samples.map(([label], i) => (
            <button key={i} aria-pressed={i === choice} onClick={() => choose(i)}>
              {label}
            </button>
          ))}
        </div>
        <div aria-live="polite" aria-atomic="true">
          <blockquote>
            <MessageSquareText />
            {message}
          </blockquote>
          <small>{t('Example draft', 'ምሳሌ ረቂቅ')}</small>
          <h3>
            {name} · {time}
          </h3>
          <p>
            <Repeat2 />
            {repeat}
          </p>
          <p>
            <AlarmClock />
            {alert}
          </p>
        </div>
      </div>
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
      t('Do I need an account?', 'መለያ ያስፈልገኛል?'),
      t(
        'No. You can compare eligibility, check evidence, add public sources and track applications as a guest. Where available, optional Google sign-in lets you sync selected opportunities across devices.',
        'አያስፈልግም። እንደ እንግዳ የብቁነት መስፈርቶችን ማነጻጸር፣ ምንጮችን ማረጋገጥ፣ ተጨማሪ ምንጮችን ማከልና ማመልከቻዎችን መከታተል ይችላሉ። አገልግሎቱ ሲኖር በGoogle መለያ ገብተው የመረጧቸውን ዕድሎች በመሣሪያዎችዎ ላይ ማመሳሰል ይችላሉ።',
      ),
    ],
    [
      t('What leaves my device?', 'ከመሣሪያዬ የሚወጣው ምን መረጃ ነው?'),
      t(
        'Reading and passage search run on your device. A provider lookup sends the page ID. Search links send the displayed query to Google. Sync sends selected records to Firebase. Original files require a separate choice. Optional background alerts share a push address and times with the scheduler on Vercel.',
        'ሰነዱን ማንበብና በውስጡ መፈለግ በመሣሪያዎ ላይ ይከናወናሉ። የተቋሙን ገጽ ሲያዩ የገጹ መለያ ይላካል። የፍለጋ አገናኝ ሲከፍቱ ጥያቄው ወደ Google ይላካል። ለማመሳሰል የመረጡት መረጃ ወደ Firebase ይላካል። የዋናው ፋይል ምትኬ የተለየ ምርጫ ነው። የዳራ ማሳወቂያ ካበሩ አድራሻውና ሰዓቶች ወደ Vercel ይላካሉ።',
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
        'Choose Save offline and wait for the offline-ready indicator. You can reopen saved notices, search them, check sources, read past translations and update tasks in the same browser. Checking public pages, syncing and the first download of scan languages need internet.',
        'አስቀምጥን ይምረጡና ያለ በይነመረብ ለመሥራት ዝግጁ እስኪሆን ይጠብቁ። በዚሁ አሳሽ የተቀመጡ ሰነዶችን መክፈትና መፈለግ፣ ምንጮችን ማረጋገጥ፣ የቀድሞ ትርጉሞችን ማንበብና የሥራ ዝርዝርዎን ማዘመን ይችላሉ። ድረ ገጾችን ለማየት፣ ለማመሳሰልና የቋንቋ ፋይሎችን ለመጀመሪያ ጊዜ ማውረድ በይነመረብ ይፈልጋሉ።',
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

export function Landing({
  section,
  accountEntry,
  ...progress
}: SampleProgress & { section?: string; accountEntry: ReactNode }) {
  const { t } = useLanguage()
  useEffect(() => {
    if (section) focusSection(section)
  }, [section])
  return (
    <div className="landing" id="home">
      <Masthead accountEntry={accountEntry} />
      <main id="main" tabIndex={-1}>
        <Hero />
        <Demonstration {...progress} />
        <PlannerDemo />
        <Story />
        <Questions />
      </main>
      <footer className="landing-footer">
        <Brand />
        <span>
          {t(
            "Don't just read a document. Understand your opportunities.",
            'ሰነድ በማንበብ ብቻ አይወሰኑ። ዕድሎችዎን ይረዱ።',
          )}
        </span>
        <a className="back-top" href="#home">
          {t('Back to top', 'ወደ ላይ ተመለስ')}
          <ArrowUp />
        </a>
      </footer>
    </div>
  )
}
