'use client'
import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Opportunities } from './opportunities'
import { Planner, usePlannerDraft } from './planner'
import { AppShell, Library, Overview } from './shell'
import { Landing } from './landing'
import { DocumentUploader, NewAnalysis, useDocumentUpload } from './uploader'
import { LanguageContext, EmptyState, ErrorState, ProcessingState } from './common'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { example } from '@/lib/example'
import type { Language, Notice, T } from '@/lib/types'
import { saveNotice, deleteNotice, savedNotices, setting, setSetting } from '@/lib/database'
import { Reader } from './workspace'
import { useAccount } from './use-account'
import { AccountStatus } from './account'
import { Settings } from './preferences'
import { ReminderBanner, ReminderProvider } from './reminders'
import { GeminiKeyButton } from './gemini-key'
import { useNoticeRequests } from './use-notice-requests'

export function NoticeApp() {
  const [route, setRoute] = useState('home')
  const [deviceLanguage, lang] = useState<Language>('en')
  const [deviceName, setName] = useState('')
  const [online, setOnline] = useState(true)
  const [ready, setReady] = useState(false)
  const [draft, setDraft] = useState<Notice>()
  const [exampleChecks, setExampleChecks] = useState<string[]>([])
  const [examplePlan, setExamplePlan] = useState<Notice['opportunity']>()
  const [removing, remove] = useState<Notice>()
  const [pending, replaceDraft] = useState<Notice>()
  const [warning, warn] = useState('')
  const [apiKey, setKey] = useState('')
  const [saving, busy] = useState(false)
  const [path, id, category, evidenceIndex] = route.split('/')
  const account = useAccount(online, path === 'settings')
  const language = account.prefs?.language ?? deviceLanguage
  const name = account.prefs?.name ?? deviceName
  const t: T = (e, a) => (language === 'am' ? a : e)
  const planner = usePlannerDraft(route, t)
  const upload = useDocumentUpload(t, replaceDraft)
  const onUploader = path === 'overview' || path === 'new'
  const requests = useNoticeRequests(
    path === 'notice' ? id : undefined,
    language,
    apiKey,
    t,
    update,
  )
  const background = [...requests.jobs].filter(([jobId]) => path !== 'notice' || jobId !== id)
  const unsaved = !!(
    planner.dirty ||
    draft ||
    pending ||
    upload.file ||
    upload.status ||
    [...requests.jobs.values()].some((job) => job.status === 'waiting')
  )
  const saved = useLiveQuery(() => savedNotices(account.uid || undefined), [account.uid])
  // Dexie may still be returning the last snapshot as an account changes.
  const items = useMemo(
    () => (saved || []).filter((n) => !n.owner || n.owner === account.uid),
    [saved, account.uid],
  )
  // Keep the reader mounted until Dexie delivers the persisted version.
  // Clearing a draft as soon as the write resolves can reset an open section.
  useEffect(() => {
    if (draft && items.some((item) => item.id === draft.id)) setDraft(undefined)
  }, [draft, items])
  const current = items.find((n) => n.id === id)
  const notice =
    id === 'example'
      ? { ...example, checked: exampleChecks, opportunity: examplePlan }
      : current || (draft?.id === id ? draft : undefined)
  useEffect(() => {
    const navigate = () => {
      const next = location.hash.slice(1) || 'home'
      setRoute(next)
      if (next.startsWith('home/')) return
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
    const openReminder = (e: MessageEvent) => {
      if (
        e.data?.type === 'nl:open' &&
        /^(?:notice\/[\w-]+\/dates|planner|reminders|settings\/reminders|overview)$/.test(
          e.data.target,
        )
      )
        location.hash = e.data.target
    }
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', openReminder)
      navigator.serviceWorker.addEventListener('controllerchange', checkReady)
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(checkReady)
      navigator.serviceWorker.ready.then(checkReady)
    }
    return () => {
      navigator.serviceWorker?.removeEventListener('message', openReminder)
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
    if (!pending || draft || !onUploader) return
    // A scan can finish in another section. Only open results from an upload view.
    if (location.hash !== '#new' && location.hash !== '#overview') return
    setDraft(pending)
    replaceDraft(undefined)
    location.hash = 'notice/' + pending.id
  }, [draft, pending, onUploader])
  useEffect(() => {
    if (!unsaved) return
    function leave(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', leave)
    return () => window.removeEventListener('beforeunload', leave)
  }, [unsaved])
  async function update(n: Notice, persist = false) {
    if (n.id === 'example') {
      setExampleChecks(n.checked)
      setExamplePlan(n.opportunity)
      return true
    }
    warn('')
    n = { ...n, updated: Date.now() }
    const alreadySaved = items.some((item) => item.id === n.id)
    if (!persist && !alreadySaved) {
      setDraft((previous) => (previous?.id === n.id ? n : previous))
      return true
    }
    busy(true)
    try {
      await saveNotice(n, alreadySaved, account.uid || undefined)
      return true
    } catch (error) {
      warn(
        error instanceof Error && error.message === 'stale'
          ? t(
              'This copy changed while you were editing. Review the latest version and try again.',
              'ሲያስተካክሉ ቅጂው ተቀይሯል። አዲሱን ቅጂ አይተው እንደገና ይሞክሩ።',
            )
          : t(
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
      await deleteNotice(removing.id, removing.owner, removing.localVersion)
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
  const uploader = (
    <DocumentUploader
      upload={upload}
      keyControl={<GeminiKeyButton {...{ apiKey, setKey, online }} />}
    />
  )
  const uploadNotice =
    !onUploader && (pending || upload.status || upload.file || upload.error) ? (
      <div className="draft-line scan-line">
        <a href="#new">
          <span role="status">
            {pending
              ? t('Reading complete · Open results', 'ተነቧል · ውጤቱን ይክፈቱ')
              : upload.status ||
                (upload.error
                  ? t('Could not read the file · Review', 'ፋይሉ አልተነበበም · ይመልከቱ')
                  : t('Continue with selected file', 'በተመረጠው ፋይል ይቀጥሉ'))}
          </span>
          {upload.status && t(' · View progress', ' · ሂደቱን ይመልከቱ')}
        </a>
        {upload.status && (
          <Button size="sm" variant="ghost" onClick={upload.reset}>
            {t('Cancel', 'ተው')}
          </Button>
        )}
      </div>
    ) : null
  const requestNotice = background.map(([jobId, job]) => {
    const item = draft?.id === jobId ? draft : items.find((n) => n.id === jobId)
    if (!item) return null
    const waiting = job.status === 'waiting'
    return (
      <div key={jobId} className="draft-line scan-line">
        <a href={'#notice/' + jobId + (job.action === 'translate' ? '/translate' : '')}>
          <span role="status">
            {waiting
              ? t('Waiting for Gemini…', 'የGemini መልስ በመጠበቅ ላይ…')
              : job.status === 'failed'
                ? t('Gemini request failed · Review', 'የGemini ጥያቄ አልተሳካም · ይመልከቱ')
                : t('Gemini response ready', 'የGemini መልስ ዝግጁ ነው')}
          </span>{' '}
          · {item.title}
        </a>
        <Button variant="ghost" size="sm" onClick={() => requests.stop(jobId)}>
          {waiting ? t('Stop waiting', 'መጠበቅ አቁም') : t('Dismiss', 'ዝጋ')}
        </Button>
      </div>
    )
  })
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
          if (account.prefs) {
            void account.select([], false, { name, language: l })
            return
          }
          lang(l)
          setSetting('language', l)
        },
      }}
    >
      <ReminderProvider items={items} route={route} loaded={Array.isArray(saved)} online={online}>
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
        {path !== 'planner' && planner.dirty && (
          <div className="draft-line">
            <a href="#planner">
              {planner.status || t('Resume reminder draft', 'የማስታወሻ ረቂቁን ይቀጥሉ')}
            </a>
          </div>
        )}
        {path === 'home' ? (
          <>
            {uploadNotice}
            {requestNotice}
            <ReminderBanner />
            <Landing section={id} checked={exampleChecks} onCheck={setExampleChecks} />
          </>
        ) : (
          <AppShell
            accountStatus={<AccountStatus account={account} />}
            path={path}
            online={online}
            items={items}
            ready={ready}
          >
            {uploadNotice}
            {requestNotice}
            {(warning || storageError) && <ErrorState>{warning || storageError}</ErrorState>}
            {draft && draft.id !== id && !requests.jobs.has(draft.id) && (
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
              <Overview
                items={items}
                name={name}
                loading={saved === undefined}
                uploader={uploader}
              />
            ) : path === 'planner' ? (
              <Planner draft={planner} items={items} />
            ) : path === 'new' ? (
              <NewAnalysis>{uploader}</NewAnalysis>
            ) : path === 'settings' ? (
              <Settings
                {...{ name, setName, online, apiKey, setKey, items, ready, account }}
                onExit={() => {
                  setKey('')
                  for (const job of requests.jobs.keys()) requests.stop(job)
                  remove(undefined)
                  warn('')
                }}
              />
            ) : path === 'notice' && notice ? (
              <Reader
                key={id}
                {...{ notice, category, online, apiKey, setKey, update, saving, remove, requests }}
                evidenceIndex={evidenceIndex}
                saved={!!current}
                account={!!account.uid}
                link={account.links.find((l) => l.id === id)}
              />
            ) : saved === undefined ? (
              <ProcessingState>{t('Opening your notices…', 'በመክፈት ላይ…')}</ProcessingState>
            ) : path === 'opportunities' ? (
              <Opportunities
                items={items}
                update={update}
                disabled={saving}
                busy={(id) => requests.jobs.get(id)?.status === 'waiting'}
              />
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
          open={!!pending && !!draft && onUploader}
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
              disabled={saving || (!!draft && requests.jobs.get(draft.id)?.status === 'waiting')}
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
                if (draft) requests.stop(draft.id)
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
            (account.links.some((link) => link.id === removing?.id)
              ? t(
                  'Deletion will also sync to the cloud and other devices when online. ',
                  'ሲገናኙ ከክላውድና ከሌሎች መሣሪያዎችም ይሰረዛል። ',
                )
              : '') +
            (removing?.title || '') +
            t(
              ' and its analysis, translations, checklist and reminders will be removed from this browser. Imported calendar events must be removed separately. This cannot be undone.',
              ' እና ትንታኔው፣ ትርጉሙ፣ የሥራ ዝርዝሩና ማስታወሻዎቹ ከዚህ አሳሽ ይሰረዛሉ። ወደ ቀን መቁጠሪያ ያስገቧቸውን ለብቻ ይሰርዙ። መመለስ አይቻልም።',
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
                if (removing) requests.stop(removing.id)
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
      </ReminderProvider>
    </LanguageContext.Provider>
  )
}
