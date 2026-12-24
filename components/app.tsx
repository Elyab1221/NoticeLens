'use client'
import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AppShell, Library, Overview } from './shell'
import { Landing } from './landing'
import { DocumentUploader, NewAnalysis } from './uploader'
import { LanguageContext, EmptyState, ErrorState, ProcessingState } from './common'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { example } from '@/lib/example'
import type { Language, Notice, T } from '@/lib/types'
import { db, savedNotices, setting, setSetting } from '@/lib/database'
import { Reader } from './workspace'
import { Settings } from './preferences'

export function NoticeApp() {
  const [route, setRoute] = useState('home')
  const [language, lang] = useState<Language>('en')
  const [name, setName] = useState('')
  const [online, setOnline] = useState(true)
  const [ready, setReady] = useState(false)
  const [draft, setDraft] = useState<Notice>()
  const [removing, remove] = useState<Notice>()
  const [pending, replaceDraft] = useState<Notice>()
  const [warning, warn] = useState('')
  const [apiKey, setKey] = useState('')
  const [saving, busy] = useState(false)
  const [path, id, category] = route.split('/')
  const t: T = (e, a) => (language === 'am' ? a : e)
  const saved = useLiveQuery(savedNotices, [])
  const items = saved || []
  const current = items.find((n) => n.id === id)
  const notice = id === 'example' ? example : current || (draft?.id === id ? draft : undefined)
  useEffect(() => {
    const navigate = () => {
      setRoute(location.hash.slice(1) || 'home')
      window.scrollTo(0, 0)
      requestAnimationFrame(() => document.getElementById('main')?.focus({ preventScroll: true }))
    }
    const connection = () => setOnline(navigator.onLine)
    navigate()
    connection()
    lang(setting('language') === 'am' ? 'am' : 'en')
    setName(setting('name'))
    window.addEventListener('hashchange', navigate)
    window.addEventListener('online', connection)
    window.addEventListener('offline', connection)
    const checkReady = async () => {
      try {
        const keys = await caches.keys()
        const name = keys.find((k) => k.startsWith('notice-lens-shell-'))
        setReady(
          Boolean(
            name &&
            navigator.serviceWorker.controller &&
            (await caches.match('/', { cacheName: name })),
          ),
        )
      } catch {
        setReady(false)
      }
    }
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', checkReady)
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(checkReady)
      navigator.serviceWorker.ready.then(checkReady)
    }
    return () => {
      navigator.serviceWorker?.removeEventListener('controllerchange', checkReady)
      window.removeEventListener('hashchange', navigate)
      window.removeEventListener('online', connection)
      window.removeEventListener('offline', connection)
    }
  }, [])
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])
  useEffect(() => {
    if (!draft) return
    function leave(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', leave)
    return () => window.removeEventListener('beforeunload', leave)
  }, [draft])
  async function update(n: Notice, persist = false) {
    if (n.id === 'example') return false
    warn('')
    if (!persist && !current) {
      setDraft(n)
      return true
    }
    busy(true)
    try {
      if (current) {
        const changed = await db.notices.update(n.id, n)
        if (!changed) throw Error()
      } else await db.notices.put(n)
      if (draft?.id === n.id) setDraft(undefined)
      return true
    } catch {
      warn(
        t(
          'Could not save on this device. Check available space and browser permissions.',
          'በዚህ መሣሪያ ማስቀመጥ አልተቻለም። የማከማቻ ቦታውን ያረጋግጡ።',
        ),
      )
      return false
    } finally {
      busy(false)
    }
  }
  async function removeNotice() {
    if (!removing) return
    try {
      await db.notices.delete(removing.id)
      if (path === 'notice') location.hash = 'notices'
      remove(undefined)
      warn('')
    } catch {
      remove(undefined)
      warn(t('Could not remove this copy. Please try again.', 'ይህን ቅጂ ማስወገድ አልተቻለም።'))
    }
  }
  const showDraft = (n: Notice) => {
    setDraft(n)
    location.hash = 'notice/' + n.id
  }
  const uploader = <DocumentUploader onComplete={(n) => (draft ? replaceDraft(n) : showDraft(n))} />
  const storageError =
    saved === null
      ? t(
          'Local storage is unavailable. You can review a new document, but changes cannot be saved.',
          'ማከማቻው አይሰራም። ሰነድ ማንበብ ይችላሉ፣ ማስቀመጥ ግን አይቻልም።',
        )
      : ''
  return (
    <LanguageContext.Provider
      value={{
        language,
        t,
        setLanguage: (l) => {
          lang(l)
          setSetting('language', l)
        },
      }}
    >
      <a
        className="sr-only focus:not-sr-only"
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
      >
        {t('Skip to content', 'ወደ ይዘቱ ይሂዱ')}
      </a>
      {path === 'home' ? (
        <Landing />
      ) : (
        <AppShell path={path} online={online} items={items} ready={ready}>
          {(warning || storageError) && <ErrorState>{warning || storageError}</ErrorState>}
          {draft && draft.id !== id && (
            <div className="draft-line">
              <a href={'#notice/' + draft.id}>
                {t('Resume unsaved notice', 'ያልተቀመጠ ሰነድ ይክፈቱ')} · {draft.title}
              </a>
              <Button size="sm" variant="ghost" onClick={() => remove(draft)}>
                {t('Discard', 'አስወግድ')}
              </Button>
            </div>
          )}
          {path === 'overview' ? (
            <Overview items={items} name={name} loading={saved === undefined} uploader={uploader} />
          ) : path === 'new' ? (
            <NewAnalysis>{uploader}</NewAnalysis>
          ) : path === 'settings' ? (
            <Settings {...{ name, setName, online, apiKey, setKey, items, ready }} />
          ) : path === 'notice' && notice ? (
            <Reader
              key={id}
              {...{ notice, category, online, apiKey, update, saving, remove }}
              saved={!!current}
            />
          ) : saved === undefined ? (
            <ProcessingState>{t('Opening your notices…', 'በመክፈት ላይ…')}</ProcessingState>
          ) : path === 'notices' || path === 'offline' ? (
            <Library items={items} offline={path === 'offline'} remove={remove} />
          ) : (
            <div className="container-page">
              <EmptyState title={t('Notice unavailable', 'ሰነዱ አልተገኘም')} action>
                {t(
                  'This notice was not saved in this browser, or has been deleted.',
                  'ሰነዱ በዚህ አሳሽ አልተቀመጠም ወይም ተሰርዟል።',
                )}
              </EmptyState>
            </div>
          )}
        </AppShell>
      )}
      <Dialog
        open={!!pending}
        onClose={() => replaceDraft(undefined)}
        title={t('Replace the unsaved notice?', 'ያልተቀመጠውን ሰነድ ይተኩ?')}
        description={t(
          'This draft will be lost. You can save it before opening the new file.',
          'አሁን ያለው ሰነድ ይጠፋል። አዲሱን ከመክፈትዎ በፊት ያስቀምጡ።',
        )}
        close={t('Close', 'ዝጋ')}
      >
        <div className="buttons">
          <Button
            disabled={saving}
            onClick={async () => {
              if (draft && pending && (await update(draft, true))) {
                showDraft(pending)
                replaceDraft(undefined)
              }
            }}
          >
            {t('Save and continue', 'አስቀምጥና ቀጥል')}
          </Button>
          <Button
            variant="destructive"
            disabled={saving}
            onClick={() => {
              if (pending) showDraft(pending)
              replaceDraft(undefined)
            }}
          >
            {t('Discard and continue', 'አስወግድና ቀጥል')}
          </Button>
          <Button variant="ghost" disabled={saving} onClick={() => replaceDraft(undefined)}>
            {t('Cancel', 'ተው')}
          </Button>
        </div>
      </Dialog>
      <Dialog
        open={!!removing}
        onClose={() => remove(undefined)}
        title={t('Remove this notice?', 'ሰነዱን ያስወግዱ?')}
        close={t('Close', 'ዝጋ')}
        description={
          (removing?.title || '') +
          t(
            ' and its analysis, translations and checklist will be removed from this browser. This cannot be undone.',
            ' እና ትንታኔው፣ ትርጉሙ እና የሥራ ዝርዝሩ ከዚህ አሳሽ ይሰረዛሉ። መመለስ አይቻልም።',
          )
        }
      >
        <div className="buttons">
          <Button variant="outline" onClick={() => remove(undefined)}>
            {t('Cancel', 'ተው')}
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (draft && draft.id === removing?.id) {
                setDraft(undefined)
                remove(undefined)
                if (id === draft.id) location.hash = 'overview'
              } else void removeNotice()
            }}
          >
            {t('Remove permanently', 'ሙሉ በሙሉ ሰርዝ')}
          </Button>
        </div>
      </Dialog>
    </LanguageContext.Provider>
  )
}
