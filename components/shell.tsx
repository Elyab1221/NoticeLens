'use client'
import { dateHeading } from '@/lib/calendar-dates'
import { dateLocale, categoryName } from '@/lib/types'
import { sourceReference } from '@/lib/types'
import {
  GraduationCap,
  CalendarClock,
  LayoutDashboard,
  Files,
  FilePlus2,
  HardDrive,
  Settings2,
  WifiOff,
  ArrowRight,
  Clock3,
  ChevronRight,
  CalendarDays,
  FileText,
  Search,
  Trash2,
  BookOpen,
  FileSearch,
} from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import {
  Brand,
  ThemeToggle,
  LanguageSwitcher,
  ConnectionStatus,
  EmptyState,
  Saved,
  useLanguage,
  ProcessingState,
} from './common'
import { OpportunitySummary } from './opportunities'
import { Button } from './ui/button'
import { ReminderBanner, ReminderBell, useReminders } from './reminders'
import { deadlineConflict } from '@/lib/timeline'
import { nextDue } from '@/lib/planner'
import { bytesOf, readableBytes } from '@/lib/database'
import type { Deadline } from '@/lib/reminders'
import type { Notice } from '@/lib/types'

export function AppShell({
  children,
  accountStatus,
  accountEntry,
  path,
  online,
  items,
  ready,
}: {
  children: ReactNode
  accountStatus: ReactNode
  accountEntry: ReactNode
  path: string
  online: boolean
  items: Notice[]
  ready: boolean
}) {
  const { t } = useLanguage()
  const nav = [
    ['overview', LayoutDashboard, t('Overview', 'አጠቃላይ'), t('Home', 'መነሻ')],
    ['opportunities', GraduationCap, t('My Opportunities', 'የትምህርት ዕድሎቼ'), t('Track', 'ዕድሎች')],
    ['notices', Files, t('My Notices', 'ማስታወቂያዎቼ'), t('Notices', 'ሰነዶች')],
    ['new', FilePlus2, t('New Analysis', 'አዲስ ትንታኔ'), t('Analyze', 'ትንታኔ')],
    ['planner', CalendarClock, t('Planner', 'ዕቅድ'), t('Plan', 'ዕቅድ')],
    ['offline', HardDrive, t('Saved Offline', 'ከመስመር ውጭ የተቀመጡ'), t('Offline', 'የተቀመጡ')],
    ['settings', Settings2, t('Settings', 'ቅንብሮች'), t('Settings', 'ቅንብር')],
  ] as const
  const bytes = useMemo(() => items.reduce((a, n) => a + bytesOf(n), 0), [items])
  const active = path === 'notice' ? 'notices' : path
  return (
    <div className={'app-shell ' + (path === 'notice' ? 'reading' : '')}>
      <aside className="sidebar">
        <Brand />
        <nav aria-label={t('Workspace', 'የሥራ ቦታ')}>
          {nav.map(([id, Icon, label, short]) => (
            <a
              key={id}
              href={'#' + id}
              title={label}
              aria-label={label}
              aria-current={active === id ? 'page' : undefined}
            >
              <Icon />
              <span>{label}</span>
              <small>{short}</small>
            </a>
          ))}
        </nav>
        <div className="side-foot">
          {accountStatus}
          <ConnectionStatus online={online} />
          <a href="#settings">
            <HardDrive />
            {readableBytes(bytes, t)} {t('on device', 'በመሣሪያዎ ላይ')}
          </a>
          <small>
            {ready
              ? t('Ready for offline reading', 'ያለ በይነመረብ ለማንበብ ዝግጁ ነው')
              : t('Offline app not ready', 'ከመስመር ውጭ ለመጠቀም አልተዘጋጀም')}
          </small>
        </div>
      </aside>
      <div className="shell-body">
        <header className="app-bar">
          <Brand />
          <span>
            {path === 'notice'
              ? t('Document workspace', 'የሰነድ ትንታኔ')
              : nav.find(([id]) => id === path)?.[2]}
          </span>
          <div>
            <ConnectionStatus online={online} />
            <ReminderBell />
            {accountEntry}
            <ThemeToggle /> <LanguageSwitcher />
          </div>
        </header>
        {path !== 'settings' && <div className="mobile-cloud">{accountStatus}</div>}
        <ReminderBanner />
        {!online && (
          <div className="offline-info">
            <WifiOff />
            {t(
              'Saved notices, checklists and reminders work offline. Connect to check online sources or sync.',
              'የተቀመጡ ሰነዶች፣ የሥራ ዝርዝሮችና ማስታወሻዎች ያለ በይነመረብ ይሰራሉ። ድረ ገጾችን ለመመልከትና ለማመሳሰል በይነመረብ ያገናኙ።',
            )}
          </div>
        )}
        <main id="main" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  )
}
export function NoticeListItem({
  notice: n,
  onDelete,
}: {
  notice: Notice
  onDelete?: (n: Notice) => void
}) {
  const { t } = useLanguage()
  return (
    <div className="list-item">
      <a href={'#notice/' + n.id}>
        <span className="row-icon">
          <FileText />
        </span>
        <div>
          <h3>{n.title}</h3>
          <p>
            {new Date(n.created).toLocaleDateString(dateLocale(t), {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}{' '}
            ·{' '}
            {n.sourceKind === 'text' ? (
              sourceReference(n, 1, t)
            ) : (
              <>
                {n.pages.length} {t(n.pages.length === 1 ? 'page' : 'pages', 'ገጽ')}
              </>
            )}
          </p>
          <Saved />
        </div>
        {!onDelete && <ChevronRight />}
      </a>
      {onDelete && (
        <Button
          size="icon"
          variant="ghost"
          onClick={() => onDelete(n)}
          title={t('Delete', 'ሰርዝ')}
          aria-label={t('Delete ', 'ይሰርዙ ') + n.title}
        >
          <Trash2 />
        </Button>
      )}
    </div>
  )
}
export function DeadlineItem({ fact, notice, iso, confirmedByUser }: Omit<Deadline, 'key'>) {
  const { t } = useLanguage()
  const review = deadlineConflict(notice)
  return (
    <a className="deadline" href={'#notice/' + notice.id + '/dates/' + notice.facts.indexOf(fact)}>
      <CalendarDays />
      <div>
        <b>{dateHeading(confirmedByUser ? iso : fact.value, t)}</b>
        {confirmedByUser && (
          <small>{t('Reminder date chosen on this device', 'ለማስታወሻ በዚህ መሣሪያ የተመረጠ ቀን')}</small>
        )}
        <p>{notice.title}</p>
        {review && (
          <small className="check-dates">
            {t('Possible conflict · Compare deadlines', 'ቀናቱ ይለያያሉ · ያነጻጽሩ')}
          </small>
        )}
      </div>
      <ChevronRight />
    </a>
  )
}
export function Overview({
  items,
  loading,
  uploader,
  name,
}: {
  items: Notice[]
  loading: boolean
  uploader: ReactNode
  name: string
}) {
  const { t } = useLanguage()
  const { dates: allDates, tasks, today } = useReminders()
  const dates = allDates.filter((d) => d.role === 'deadline' && !d.completed)
  const upcoming = tasks
    .map((task) => ({ task, iso: nextDue(task, today) }))
    .filter((item) => item.iso)
    .sort((a, b) => (a.iso + a.task.time).localeCompare(b.iso + b.task.time))
  return (
    <div className="container-page">
      <header className="page-title">
        <h1>
          {name ? t('Welcome, ' + name, 'እንኳን ደህና መጡ፣ ' + name) : t('Your workspace', 'የሥራ ቦታዎ')}
        </h1>
        <p>
          {t('Read a new notice or pick up where you left off.', 'አዲስ ማስታወቂያ ያንብቡ ወይም ከቆሙበት ይቀጥሉ።')}
        </p>
      </header>
      {!loading && <OpportunitySummary items={items} due={dates.length} />}
      {uploader}
      {loading ? (
        <ProcessingState>{t('Opening your notices…', 'በመክፈት ላይ…')}</ProcessingState>
      ) : (
        <div className="overview-grid">
          <section>
            <div className="section-top">
              <h2>
                <Clock3 />
                {t('Recent notices', 'የቅርብ ጊዜ ማስታወቂያዎች')}
              </h2>
              {!!items.length && (
                <a href="#notices">
                  {t('View all', 'ሁሉም')}
                  <ArrowRight />
                </a>
              )}
            </div>
            {items.length ? (
              items.slice(0, 4).map((n) => <NoticeListItem key={n.id} notice={n} />)
            ) : (
              <EmptyState title={t('Your first notice starts here', 'የመጀመሪያ ማስታወቂያዎን እዚህ ይጀምሩ')}>
                {t(
                  'Choose a file above to find important dates and instructions. Save the analysis to return to it here.',
                  'ቀኖችንና መመሪያዎችን ለማግኘት ፋይል ይምረጡ። ትንታኔውን እዚህ ለማየት ያስቀምጡ።',
                )}
              </EmptyState>
            )}
            {!items.length && (
              <Button variant="link" asChild>
                <a href="#notice/example">
                  <BookOpen />
                  {t('Explore a sample scholarship', 'የትምህርት ዕድል ምሳሌ ይመልከቱ')}
                </a>
              </Button>
            )}
          </section>
          <section>
            <div className="section-top">
              <h2>
                <CalendarDays />
                {t('Upcoming deadlines', 'መጪ ቀነ ገደቦች')}
              </h2>
              <a href="#planner">
                {t('Timeline', 'የጊዜ ሰሌዳ')}
                <ArrowRight />
              </a>
            </div>
            {dates.length ? (
              dates
                .slice(0, 5)
                .map(({ key, ...deadline }) => <DeadlineItem key={key} {...deadline} />)
            ) : (
              <p className="subtle">
                {t(
                  'No upcoming deadlines found in your saved notices.',
                  'በተቀመጡ ሰነዶች ውስጥ መጪ ቀነ ገደብ አልተገኘም።',
                )}
              </p>
            )}
            <div className="section-top planner-top">
              <h2>
                <CalendarClock />
                {t('Planner', 'ዕቅድ')}
              </h2>
              <a href="#planner">
                {t('Add reminder', 'ማስታወሻ ጨምር')}
                <ArrowRight />
              </a>
            </div>
            {upcoming.length ? (
              upcoming.slice(0, 3).map(({ task, iso }) => (
                <a className="deadline" key={task.id} href="#planner">
                  <CalendarClock />
                  <div>
                    <b>
                      {iso} · {task.time}
                    </b>
                    <p>{task.title}</p>
                  </div>
                  <ChevronRight />
                </a>
              ))
            ) : (
              <p className="subtle">
                {t(
                  'Turn messages or photos into reminders for bills, renewals and bookings.',
                  'መልዕክቶችንና ፎቶዎችን ለክፍያ፣ ለእድሳትና ለቀጠሮ ማስታወሻ ይቀይሩ።',
                )}
              </p>
            )}
            <a className="saved-line" href="#offline">
              <HardDrive />
              {t('Saved offline', 'የተቀመጡ ሰነዶች')}
              <span>{items.length}</span>
              <ChevronRight />
            </a>
          </section>
        </div>
      )}
    </div>
  )
}
export function Library({
  items,
  offline,
  remove,
}: {
  items: Notice[]
  offline: boolean
  remove: (n: Notice) => void
}) {
  const { t } = useLanguage()
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const results = items.filter(
    (n) =>
      !query ||
      [
        n.title,
        n.category,
        categoryName(n.category, t),
        n.summary,
        n.original?.name,
        ...n.pages.map((p) => p.text),
        ...n.translations.map((v) => v.translated),
        ...(n.research || []).flatMap((s) => [s.title, s.text, s.url]),
      ].some((v) => v?.toLowerCase().includes(query)),
  )
  return (
    <div className="container-page">
      <div className="spread">
        <header className="page-title">
          <h1>{offline ? t('Saved offline', 'የተቀመጡ ሰነዶች') : t('My notices', 'ማስታወቂያዎቼ')}</h1>
          <p>
            {offline
              ? t(
                  'These copies are in this browser and can be read without internet.',
                  'ቅጂዎቹ በዚህ አሳሽ ውስጥ ያለ በይነመረብ ይነበባሉ።',
                )
              : t(
                  'Search titles, source text and translations on this device.',
                  'ርዕሶችን፣ ዋናውን ጽሑፍና ትርጉሞችን ይፈልጉ።',
                )}
          </p>
        </header>
        {!!items.length && (
          <Button asChild>
            <a href="#new">
              <FileSearch />
              {t('New analysis', 'አዲስ ትንታኔ')}
            </a>
          </Button>
        )}
      </div>
      {!offline && (
        <a className="saved-line mobile-offline" href="#offline">
          <HardDrive />
          {t('Saved Offline', 'ከመስመር ውጭ የተቀመጡ')}
          <ChevronRight />
        </a>
      )}
      {!!items.length && (
        <label className="search">
          <Search />
          <input
            type="search"
            aria-label={t('Search notices', 'ማስታወቂያ ይፈልጉ')}
            placeholder={t('Search notices', 'ማስታወቂያ ይፈልጉ')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      )}
      {results.map((n) => (
        <NoticeListItem key={n.id} notice={n} onDelete={remove} />
      ))}
      {!results.length &&
        (query ? (
          <EmptyState title={t('No matches', 'ውጤት አልተገኘም')}>
            {t('Try a different name or a phrase from the notice.', 'ሌላ ስም ወይም ሐረግ ይሞክሩ።')}
          </EmptyState>
        ) : (
          <EmptyState action title={t('No notices saved yet', 'ምንም ሰነድ አልተቀመጠም')}>
            {t(
              'Analyze a document and choose Save offline to keep it here.',
              'ሰነዱን ይተንትኑና እዚህ ለማኖር ያስቀምጡ።',
            )}
          </EmptyState>
        ))}
    </div>
  )
}
