'use client'
import * as Select from '@radix-ui/react-select'
import {
  Check,
  Sun,
  Moon,
  ChevronDown,
  Globe2,
  WifiOff,
  CheckCircle2,
  AlertCircle,
  Landmark,
} from 'lucide-react'
import {
  createContext,
  useSyncExternalStore,
  useContext,
  useRef,
  useEffect,
  type ReactNode,
} from 'react'
import type { Fact, Language, T } from '@/lib/types'
import { example } from '@/lib/example'
import { Button } from './ui/button'

export const LanguageContext = createContext<{
  language: Language
  setLanguage: (l: Language) => void
  t: T
}>({ language: 'en', setLanguage: () => {}, t: (e) => e })
export const useLanguage = () => useContext(LanguageContext)
export function Brand() {
  return (
    <a className="brand" href="#home" aria-label="NoticeLens">
      <span aria-hidden="true" />
      NoticeLens
    </a>
  )
}
function themeChanges(refresh: () => void) {
  const observer = new MutationObserver(refresh)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}
const readTheme = () => document.documentElement.dataset.theme === 'dark'
export function ThemeToggle() {
  const { t } = useLanguage()
  const dark = useSyncExternalStore<boolean | null>(themeChanges, readTheme, () => null)
  useEffect(() => {
    if (dark === (document.documentElement.dataset.theme === 'dark'))
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', dark ? '#101916' : '#faf9f4')
  }, [dark])
  const label =
    dark === null
      ? t('Change theme', 'ገጽታ ይቀይሩ')
      : dark
        ? t('Switch to light mode', 'ወደ ብሩህ ገጽታ ቀይር')
        : t('Switch to dark mode', 'ወደ ጨለማ ገጽታ ቀይር')
  return (
    <Button
      className="theme-toggle"
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      onClick={() => {
        const theme = readTheme() ? 'light' : 'dark'
        document.documentElement.dataset.theme = theme
        try {
          localStorage.setItem('noticelens-theme', theme)
        } catch {
          /* In-memory preference only. */
        }
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </Button>
  )
}

const interfaceLanguages = [
  ['en', 'English'],
  ['am', 'አማርኛ'],
] as const

export function LanguageSwitcher() {
  const { language, setLanguage, t } = useLanguage()
  const label = t('Interface language', 'የመተግበሪያው ቋንቋ')
  const selected = t('English', 'አማርኛ')
  return (
    <Select.Root
      value={language}
      onValueChange={(next) => {
        if (next === 'en' || next === 'am') setLanguage(next)
      }}
    >
      <Select.Trigger className="language" aria-label={label + ' · ' + selected}>
        <Globe2 aria-hidden />
        <Select.Value>{selected}</Select.Value>
        <Select.Icon asChild>
          <ChevronDown aria-hidden />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className="language-menu"
          position="popper"
          align="end"
          sideOffset={6}
          collisionPadding={10}
          aria-label={label}
        >
          <Select.Viewport>
            {interfaceLanguages.map(([code, name]) => (
              <Select.Item key={code} value={code} lang={code} className="language-choice">
                <Select.ItemText>{name}</Select.ItemText>
                <Select.ItemIndicator>
                  <Check aria-hidden />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}
export function ConnectionStatus({ online }: { online: boolean }) {
  const { t } = useLanguage()
  return (
    <span role="status" className={'status ' + (online ? '' : 'offline')}>
      {online ? <i /> : <WifiOff />}
      {online ? t('Online', 'መስመር ላይ') : t('Offline', 'ከመስመር ውጭ')}
    </span>
  )
}
export function Saved() {
  const { t } = useLanguage()
  return (
    <span className="saved">
      <CheckCircle2 />
      {t('Saved on this device', 'በዚህ መሣሪያ ተቀምጧል')}
    </span>
  )
}
export function ErrorState({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [])
  return (
    <div ref={ref} tabIndex={-1} className="error" role="alert">
      <AlertCircle />
      <span>{children}</span>
    </div>
  )
}
export function ProcessingState({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="processing">
      {children}
      <i />
      <i />
      <i />
    </div>
  )
}
export function EmptyState({
  title,
  children,
  action = false,
}: {
  title: string
  children: ReactNode
  action?: boolean
}) {
  const { t } = useLanguage()
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{children}</p>
      {action && (
        <Button asChild variant="outline">
          <a href="#new">{t('Analyze a document', 'ሰነድ ይተንትኑ')}</a>
        </Button>
      )}
    </div>
  )
}
export function SamplePaper({
  highlight,
  passages,
  onSelect,
}: {
  highlight?: string
  passages?: Fact[]
  onSelect?: (index: number) => void
}) {
  const [name, title, ...text] = example.pages[0].text.split('\n\n')
  return (
    <article className="sample-paper" lang="en">
      <div className="letterhead">
        <Landmark />
        {name}
      </div>
      <h3>{title}</h3>
      {text.map((p) => {
        const i = passages?.findIndex((f) => f.quote === p) ?? -1
        const active = !!highlight && p.includes(highlight)
        const content = active ? <mark>{p}</mark> : p
        return (
          <p key={p}>
            {onSelect && i >= 0 ? (
              <button
                type="button"
                className="sample-sentence"
                aria-pressed={active}
                aria-controls="demo-results"
                onClick={() => onSelect(i)}
              >
                {content}
              </button>
            ) : (
              content
            )}
          </p>
        )
      })}
    </article>
  )
}

// An update is always optional. Preserve the browser's leave confirmation
// for in-progress editors, including when a newer release is ready.
export function useUnsavedChanges(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return
    function leave(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', leave)
    return () => window.removeEventListener('beforeunload', leave)
  }, [unsaved])
}
