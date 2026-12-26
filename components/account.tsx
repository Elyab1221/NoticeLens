'use client'
import { useState } from 'react'
import {
  Cloud,
  CloudOff,
  CloudCheck,
  LogOut,
  RefreshCw,
  CircleUserRound,
  UserRound,
} from 'lucide-react'
import type { Notice, T } from '@/lib/types'
import type { Link } from '@/lib/cloud/model'
import type { Decision } from '@/lib/cloud/sync'
import type { Account } from './use-account'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { useLanguage } from './common'
import { stageLabels } from '@/lib/opportunity'
import { readableBytes } from '@/lib/database'

function issueLabel(issue: Account['issue'], t: T) {
  switch (issue) {
    case 'popup-blocked':
      return t(
        'The browser blocked the sign-in window. Allow popups for NoticeLens or save your work and sign in here.',
        'አሳሹ የመግቢያ መስኮቱን ከልክሏል። ለNoticeLens ብቅ ባይ መስኮቶችን ይፍቀዱ ወይም ሥራዎን አስቀምጠው እዚህ ይግቡ።',
      )
    case 'cancelled':
      return t(
        'Google sign-in was not completed. You can try again or continue as a guest.',
        'በGoogle የመግባት ሂደቱ አልተጠናቀቀም። እንደገና ይሞክሩ ወይም እንደ እንግዳ ይቀጥሉ።',
      )
    case 'unsupported':
      return t(
        'This browser cannot open Google sign-in. Save your work and try a regular browser.',
        'ይህ አሳሽ የGoogle መግቢያን መክፈት አይችልም። ሥራዎን አስቀምጠው በመደበኛ አሳሽ ይሞክሩ።',
      )
    case 'session-storage':
      return t(
        'Allow site data for NoticeLens in your browser so Google can complete sign-in.',
        'በGoogle መግባት እንዲጠናቀቅ አሳሹ የNoticeLens ውሂብ እንዲያስቀምጥ ይፍቀዱ።',
      )
    case 'auth-network':
      return t(
        'Could not reach Google sign-in. Check your connection, save any drafts and reload NoticeLens.',
        'ከGoogle የመግቢያ አገልግሎት ጋር መገናኘት አልተቻለም። ግንኙነትዎን ያረጋግጡ፣ ረቂቆችዎን አስቀምጠው NoticeLensን እንደገና ይክፈቱ።',
      )
    case 'configuration':
      return t(
        'Google sign-in is unavailable on this site. Please contact the site administrator.',
        'በዚህ ጣቢያ በGoogle መግባት አይቻልም። የጣቢያውን አስተዳዳሪ ያነጋግሩ።',
      )
    case 'account-disabled':
      return t(
        'Sign-in is disabled for this account. Contact the site administrator.',
        'ይህ መለያ እንዳይገባ ታግዷል። የጣቢያውን አስተዳዳሪ ያነጋግሩ።',
      )
    case 'rate-limited':
      return t(
        'Too many sign-in attempts. Wait a few minutes and try again.',
        'ብዙ ጊዜ ለመግባት ሞክረዋል። ጥቂት ደቂቃዎች ቆይተው እንደገና ይሞክሩ።',
      )
    case 'logout':
      return t(
        'Sign-out did not finish. Try signing out again.',
        'ከመለያዎ መውጣት አልተጠናቀቀም። እንደገና ይሞክሩ።',
      )
    case 'signin':
      return t(
        'Google sign-in could not finish. Try again or continue as a guest.',
        'በGoogle መግባት አልተጠናቀቀም። እንደገና ይሞክሩ ወይም እንደ እንግዳ ይቀጥሉ።',
      )
    case 'domain':
      return t(
        'This site is not authorized for Google sign-in. Contact the site administrator.',
        'ይህ ጣቢያ በGoogle ለመግባት ፈቃድ የለውም።',
      )
    case 'permission':
      return t(
        'Access denied. Check the signed-in account and cloud permissions.',
        'ፈቃድ አልተሰጠም። መለያዎንና ፈቃዱን ያረጋግጡ።',
      )
    case 'invalid':
      return t(
        'A record could not be validated. The original has been kept.',
        'መረጃው አልተረጋገጠም። ዋናው ተጠብቋል።',
      )
    case 'size':
      return t(
        'This record exceeds the 850 KB sync limit. Your device copy is safe.',
        'መረጃው ከ850 ኪሎባይት ይበልጣል። ቅጂው በመሣሪያዎ ላይ ይቆያል።',
      )
    case 'storage':
      return t(
        'Unable to queue changes. Check browser storage.',
        'ለውጦቹን ማስቀመጥ አልተቻለም። የአሳሹን ማከማቻ ያረጋግጡ።',
      )
    case 'file':
      return t(
        'Original file transfer failed. Check storage access and the connection.',
        'ፋይሉን ማስተላለፍ አልተቻለም። ፈቃዱንና ግንኙነቱን ያረጋግጡ።',
      )
    case 'conflict':
      return t(
        'Two versions need your review. Neither has been overwritten.',
        'ሁለት ቅጂዎች ይገኛሉ። አንዱም አልተቀየረም።',
      )
    default:
      return t(
        'Could not reach the cloud. Your changes are on this device. Try again online.',
        'ከክላውድ ጋር ግንኙነት የለም። ለውጦቹ በመሣሪያዎ ላይ ተቀምጠዋል።',
      )
  }
}
function Versions({ link, notice }: { link: Link; notice?: Notice }) {
  const { t } = useLanguage()
  const other = link.other
  if (!other || other.kind === 'preferences') return null
  const labels = stageLabels(t)
  const removed = t('Marked for deletion', 'ለስረዛ የተመረጠ')
  const done = t('checked', 'የተጠናቀቁ')
  const date = (stamp?: number) => (stamp ? new Date(stamp).toLocaleString() : '')
  return (
    <dl className="versions">
      <div>
        <dt>{t('This device', 'ይህ መሣሪያ')}</dt>
        <dd>
          {link.deleted || !notice
            ? removed
            : labels[notice.opportunity?.stage || 'saved'] +
              ' · ' +
              notice.checked.length +
              ' ' +
              done}
          <small>{notice && date(notice.updated || notice.created)}</small>
        </dd>
      </div>
      <div>
        <dt>{t('Cloud', 'ክላውድ')}</dt>
        <dd>
          {other.kind === 'erased'
            ? t('Cloud data erased', 'የክላውድ መረጃ ተሰርዟል')
            : other.kind === 'removed'
              ? removed
              : labels[other.stage || 'saved'] + ' · ' + other.checked + ' ' + done}
          <small>{date(other.updated)}</small>
        </dd>
      </div>
    </dl>
  )
}
export function AccountStatus({ account: a }: { account: Account }) {
  const { t } = useLanguage()
  if (!a.uid) return null
  const review = a.issue || a.links.some((l) => l.issue)
  const Icon = review ? CloudOff : a.pending.length ? Cloud : CloudCheck
  return (
    <a href="#settings" className="cloud-state">
      <Icon />
      {review
        ? t('Review sync', 'ማመሳሰልን ያረጋግጡ')
        : a.pending.length
          ? t('Changes waiting', 'ለውጦች ይጠብቃሉ') + ' · ' + a.pending.length
          : a.session
            ? t('Signed in', 'ገብተዋል')
            : t('Device copy', 'የመሣሪያ ቅጂ')}
    </a>
  )
}
type AccessProps = { account: Account; online: boolean; unsaved: boolean }

function SignInActions({
  account: a,
  online,
  unsaved,
  onGuest,
}: AccessProps & { onGuest?: () => void }) {
  const { t } = useLanguage()
  const embedded = a.environment === 'embedded'
  const redirect = a.sameOrigin && !unsaved
  const sameTab = redirect && a.environment === 'redirect'
  const openBrowser = t(
    'Open NoticeLens in your usual browser to sign in with Google. You can still use this window as a guest.',
    'በGoogle ለመግባት NoticeLensን በመደበኛ አሳሽዎ ይክፈቱ። እዚህ እንደ እንግዳ መቀጠል ይችላሉ።',
  )
  return (
    <>
      {a.uid && (
        <p>
          {t(
            'Offline copies are available here. Sign back in to resume sync.',
            'የተቀመጡ ቅጂዎችን እዚህ ያገኛሉ። ማመሳሰልን ለመቀጠል ዳግም ይግቡ።',
          )}
        </p>
      )}
      {embedded ? (
        <p className="note" role="status">
          {openBrowser}
        </p>
      ) : (
        <>
          {online && (a.state === 'loading' || a.state === 'idle') && (
            <p role="status">
              {a.returning
                ? t('Finishing Google sign-in…', 'በGoogle መግባትን በማጠናቀቅ ላይ…')
                : t('Checking sign-in availability…', 'የመግቢያ አገልግሎትን በማረጋገጥ ላይ…')}
            </p>
          )}
          {a.state === 'missing' ? (
            <p className="note">
              {t(
                'Google sign-in is not configured on this site. All guest features remain available.',
                'በዚህ ጣቢያ በGoogle መግባት አልተዋቀረም። እንደ እንግዳ መቀጠል ይችላሉ።',
              )}
            </p>
          ) : a.state === 'failed' ? (
            <Button variant="link" disabled={!online} onClick={a.retry}>
              {t('Retry account connection', 'ግንኙነቱን እንደገና ይሞክሩ')}
            </Button>
          ) : (
            !online && <p>{t('Sign-in needs a connection.', 'ለመግባት በይነመረብ ያስፈልጋል።')}</p>
          )}

          {online && a.state === 'available' && (
            <p className="subtle" role="status">
              {a.busy
                ? t('Opening Google…', 'Google በመክፈት ላይ…')
                : unsaved
                  ? t(
                      'You have unsaved work. Google will open in a separate window. Save your work first to sign in here.',
                      'ያልተቀመጠ ሥራ አለዎት። Google በሌላ መስኮት ይከፈታል። እዚህ ለመግባት ሥራዎን ቀድመው ያስቀምጡ።',
                    )
                  : sameTab
                    ? t(
                        'Google opens in this tab and brings you back here.',
                        'Google በዚህ ትር ይከፈታል፣ ከዚያም ወደዚህ ይመለሳሉ።',
                      )
                    : redirect
                      ? t(
                          'If the sign-in window is blocked, Google will open in this tab.',
                          'የመግቢያ መስኮቱ ከታገደ Google በዚህ ትር ይከፈታል።',
                        )
                      : null}
            </p>
          )}
          {a.issue && (
            <p role="alert" className="caution">
              {issueLabel(a.issue, t)}
            </p>
          )}
        </>
      )}
      <div className="buttons">
        {!embedded && (
          <Button
            variant="outline"
            disabled={!online || a.busy || a.state !== 'available'}
            onClick={() => void a.login(sameTab, redirect)}
          >
            {t('Continue with Google', 'በGoogle ይቀጥሉ')}
          </Button>
        )}
        {!embedded &&
          online &&
          redirect &&
          a.state === 'available' &&
          (!sameTab || a.issue === 'cancelled') && (
            <Button variant="link" disabled={a.busy} onClick={() => void a.login(true, true)}>
              {a.issue === 'cancelled'
                ? t('Retry in this tab', 'በዚህ ትር እንደገና ይሞክሩ')
                : t('Use this tab instead', 'በዚህ ትር ይግቡ')}
            </Button>
          )}
        {!a.uid &&
          (onGuest ? (
            <Button variant="link" onClick={onGuest}>
              {t('Continue without an account', 'ያለ መለያ ይቀጥሉ')}
            </Button>
          ) : (
            <Button asChild variant="link">
              <a href="#overview">{t('Continue without an account', 'ያለ መለያ ይቀጥሉ')}</a>
            </Button>
          ))}
      </div>
    </>
  )
}

export function AccountEntry({ account: a }: { account: Account }) {
  const { t } = useLanguage()
  const label = a.uid ? t('My account', 'መለያዬ') : t('Sign in', 'ይግቡ')
  return (
    <Button
      className="account-entry"
      variant="ghost"
      aria-label={label}
      title={label}
      onClick={() => {
        const panel = document.getElementById('account-heading')
        if (panel) {
          panel.focus({ preventScroll: true })
          panel.scrollIntoView({ block: 'center' })
        } else a.showAccount(true)
      }}
    >
      {a.uid ? <CircleUserRound /> : <UserRound />}
      <span>{label}</span>
    </Button>
  )
}

function logoutInfo(t: T) {
  return t(
    'Your account copies will be hidden in this browser. Sign in again to access them or sync pending edits. Guest notices remain visible.',
    'ከመለያዎ ጋር ያሉ ቅጂዎች በዚህ አሳሽ ይደበቃሉ። እንደገና ሲገቡ ያገኟቸዋል። የእንግዳ ሰነዶች ይታያሉ።',
  )
}

export function AccountDialog(props: AccessProps) {
  const { t } = useLanguage()
  const { account: a } = props
  const [confirm, ask] = useState(false)
  const close = () => a.showAccount(false)
  return (
    <Dialog
      open={a.accountOpen}
      onClose={close}
      close={t('Close', 'ዝጋ')}
      title={
        confirm
          ? t('Sign out on this device?', 'ከዚህ መሣሪያ ይውጡ?')
          : t('Account and sync', 'መለያና ማመሳሰል')
      }
      description={
        confirm
          ? logoutInfo(t)
          : a.session
            ? t('Signed in with Google', 'በGoogle ገብተዋል')
            : t(
                'Use NoticeLens as a guest, or sign in to sync only the notices you choose.',
                'እንደ እንግዳ ይጠቀሙ ወይም የመረጧቸውን ሰነዶች ብቻ ለማመሳሰል ይግቡ።',
              )
      }
    >
      <div className="account-panel">
        {confirm && a.uid ? (
          <div className="buttons">
            <Button variant="outline" onClick={() => ask(false)}>
              {t('Cancel', 'ተው')}
            </Button>
            <Button
              disabled={a.busy}
              onClick={async () => {
                if (await a.logout()) close()
                else ask(false)
              }}
            >
              {t('Confirm', 'አረጋግጥ')}
            </Button>
          </div>
        ) : (
          <>
            {a.session ? (
              <p role="status">
                <strong>{a.session.email || t('Signed in', 'ገብተዋል')}</strong>
              </p>
            ) : (
              <SignInActions {...props} onGuest={close} />
            )}
            {a.uid && (
              <div className="buttons">
                <Button asChild>
                  <a href="#settings" onClick={close}>
                    {t('Manage account', 'መለያዬን አስተዳድር')}
                  </a>
                </Button>
                <Button variant="outline" disabled={a.busy} onClick={() => ask(true)}>
                  <LogOut />
                  {t('Sign out', 'ውጣ')}
                </Button>
              </div>
            )}
            {a.session && a.issue && (
              <p role="alert" className="caution">
                {issueLabel(a.issue, t)}
              </p>
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}

export function AccountPanel({
  account: a,
  unsaved,
  items,
  online,
  name,
  onExit,
}: {
  account: Account
  unsaved: boolean
  items: Notice[]
  online: boolean
  name: string
  onExit: () => void
}) {
  const { t, language } = useLanguage()
  const [ids, setIds] = useState<string[]>([])
  const [backup, setBackup] = useState(false)
  const [prefs, setPrefs] = useState(false)
  const [confirm, setConfirm] = useState<'sync' | 'delete' | 'logout' | Decision>()
  const [accepted, setAccepted] = useState<string[]>([])
  const links = new Map(a.links.map((l) => [l.id, l]))
  const selectable = items.filter((n) => {
    const link = links.get(n.id)
    return !link || !!(a.configuredStorage && !link.backup && n.original && !link.pending)
  })
  const selected = selectable.filter((n) => ids.includes(n.id) && (!links.has(n.id) || backup))
  const files = selected.reduce((total, n) => total + (n.original?.size || 0), 0)
  const action = typeof confirm === 'object' ? confirm : undefined
  const cloudErased = !!(action && links.get(action.id)?.other?.kind === 'erased')
  const title =
    confirm === 'sync'
      ? t('Sync selected data?', 'የተመረጠው መረጃ ይመሳሰል?')
      : confirm === 'delete'
        ? t('Delete all cloud data?', 'ሁሉም የክላውድ መረጃ ይሰረዝ?')
        : confirm === 'logout'
          ? t('Sign out on this device?', 'ከዚህ መሣሪያ ይውጡ?')
          : t('Keep this version?', 'ይህ ቅጂ ይቆይ?')
  const body =
    confirm === 'sync'
      ? t('Selected opportunities', 'የተመረጡ ዕድሎች') +
        ' · ' +
        selected.length +
        '. ' +
        (prefs ? t('Include first name and language. ', 'ስምና ቋንቋን ያካትታል። ') : '') +
        (backup && files
          ? t('Original files included', 'ዋና ፋይሎች ተካትተዋል') + ' (' + readableBytes(files, t) + '). '
          : t('Original files stay on your device. ', 'ዋና ፋይሎች በመሣሪያዎ ይቆያሉ። ')) +
        t('Future edits to these records will sync automatically.', 'የእነዚህ ለውጦች በራስ ሰር ይመሳሰላሉ።')
      : confirm === 'delete'
        ? t(
            'Permanently remove this account’s cloud opportunities, preferences and original backups. Device copies remain. This does not delete your Google account.',
            'የዚህ መለያ የክላውድ መረጃ፣ ምርጫዎችና ፋይሎች ይሰረዛሉ። የመሣሪያ ቅጂዎች ይቆያሉ። የGoogle መለያዎ አይሰረዝም።',
          )
        : confirm === 'logout'
          ? logoutInfo(t)
          : cloudErased && action?.keep === 'cloud'
            ? t(
                'Leave the cloud empty and stop syncing this record. Your local copy will stay on this device.',
                'ማመሳሰል ይቆማል። ቅጂዎ በዚህ መሣሪያ ይቆያል።',
              )
            : action?.keep === 'local'
              ? t(
                  'Replace the cloud version with this device’s change, including any pending deletion.',
                  'በክላውድ ላይ ያለው ቅጂ በመሣሪያዎ ለውጥ ይተካል። ስረዛንም ያካትታል።',
                )
              : t(
                  'Discard pending local changes and accept the cloud version, including a deletion.',
                  'የመሣሪያዎን ለውጥ ይተዉና የክላውዱን ቅጂ ይቀበሉ። ስረዛንም ያካትታል።',
                )
  async function proceed() {
    setConfirm(undefined)
    if (confirm === 'sync') {
      const keys = selected.map((n) => n.id)
      if (await a.select(keys, backup, prefs ? { name, language } : undefined)) {
        setAccepted([...keys, ...(prefs ? ['settings'] : [])])
        setIds([])
        setBackup(false)
        setPrefs(false)
      }
    }
    if (confirm === 'delete') {
      if (await a.erase()) setAccepted([])
    }
    if (confirm === 'logout' && (await a.logout())) onExit()
    if (action) await a.run(action)
  }
  function status(link: Link) {
    if (link.issue) return issueLabel(link.issue, t)
    if (link.pending)
      return link.deleted
        ? t('Deletion waiting', 'ስረዛ ይጠብቃል')
        : t('Waiting to sync', 'ለማመሳሰል ይጠብቃል')
    return (
      t('Synced', 'ተመሳስሏል') + (link.backup ? t(' · Original backed up', ' · ዋናው ፋይል ተቀምጧል') : '')
    )
  }
  return (
    <section className="account-panel">
      <h2 id="account-heading" tabIndex={-1}>
        {t('Account and sync', 'መለያና ማመሳሰል')}
      </h2>
      {!a.session && (
        <>
          <p>
            {t(
              'Keep using this device without an account, or sign in to share selected opportunities and progress across your devices.',
              'ያለ መለያ በዚህ መሣሪያ ይቀጥሉ ወይም በመሣሪያዎችዎ ላይ የተመረጡ ዕድሎችንና ሂደትን ለማመሳሰል ይግቡ።',
            )}
          </p>
          <SignInActions account={a} online={online} unsaved={unsaved} />
        </>
      )}
      {a.session && (
        <>
          <p>
            <strong>{a.session.email || t('Signed in with Google', 'በGoogle ገብተዋል')}</strong>
          </p>
          <p>
            {t(
              'Choose which device copies to sync. This includes extracted text, saved explanations, answers to eligibility questions, notes, translations, research and progress. Files are separate.',
              'የሚመሳሰሉ ቅጂዎችን ይምረጡ። ጽሑፍ፣ ማብራሪያ፣ የብቁነት መልሶች፣ ማስታወሻ፣ ትርጉም፣ ምርምርና ሂደት ይካተታሉ። ፋይሎች ለብቻ ይመረጣሉ።',
            )}
          </p>
          <p>
            {t(
              'Selected copies stay in this browser and are hidden when you sign out. Sign out on shared devices. Unselected guest items stay local.',
              'የተመረጡ ቅጂዎች በዚህ አሳሽ ይቆያሉ። ሲወጡ ይደበቃሉ። የሚጋሩት መሣሪያ ከሆነ ከመለያዎ ይውጡ። ያልተመረጡት አይላኩም።',
            )}
          </p>
          {a.configuredStorage && selectable.some((n) => links.has(n.id)) && !backup && (
            <p className="subtle">
              {t(
                'To add a file to an already synced notice, enable original file backup below and select the notice.',
                'የተመሳሰለ ሰነድ ዋና ፋይል ለመጨመር ከታች የፋይል ምትኬን ያብሩና ሰነዱን ይምረጡ።',
              )}
            </p>
          )}
          {!!selectable.length && (
            <fieldset className="sync-items">
              <legend>{t('On this device', 'በዚህ መሣሪያ ላይ')}</legend>
              {selectable.map((n) => (
                <label key={n.id}>
                  <input
                    type="checkbox"
                    disabled={!!links.get(n.id) && !backup}
                    checked={selected.includes(n)}
                    onChange={(e) =>
                      setIds(e.target.checked ? [...ids, n.id] : ids.filter((id) => id !== n.id))
                    }
                  />
                  <span>
                    {n.title}
                    {links.has(n.id) && t(' · Add original only', ' · ዋናውን ፋይል ብቻ ያክሉ')}
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <div className="sync-items">
            {!a.prefs && (
              <label>
                <input
                  type="checkbox"
                  checked={prefs}
                  onChange={(e) => setPrefs(e.target.checked)}
                />
                {t('Sync my first name and language', 'የእኔን ስምና ቋንቋ አመሳስል')}
              </label>
            )}
            {a.configuredStorage ? (
              !!selectable.length && (
                <label>
                  <input
                    type="checkbox"
                    checked={backup}
                    onChange={(e) => setBackup(e.target.checked)}
                  />
                  {t('Back up selected original files to cloud storage', 'ዋና ፋይሎችን በክላውድ ያስቀምጡ')} (
                  {readableBytes(files, t)})
                </label>
              )
            ) : (
              <p>
                {t(
                  'File backup is not configured. Originals stay on this device.',
                  'የፋይል ምትኬ አልተዋቀረም። ዋናው ፋይል እዚህ ይቆያል።',
                )}
              </p>
            )}
          </div>
          <div className="buttons">
            {(!!selectable.length || !a.prefs) && (
              <Button
                disabled={a.busy || (!selected.length && !prefs)}
                onClick={() => setConfirm('sync')}
              >
                <Cloud />
                {t('Sync selected', 'የተመረጡትን አመሳስል')}
              </Button>
            )}
            <Button variant="outline" disabled={a.busy || !online} onClick={() => void a.run()}>
              <RefreshCw />
              {t('Sync now', 'አሁን አመሳስል')}
            </Button>
          </div>
          <p role="status">
            {a.busy
              ? t('Syncing…', 'በማመሳሰል ላይ…')
              : a.erased
                ? t(
                    'Cloud data deleted. Device copies were kept.',
                    'የክላውድ መረጃ ተሰርዟል። የመሣሪያ ቅጂዎች ቀርተዋል።',
                  )
                : !online
                  ? t('Waiting for connection', 'ግንኙነት ይጠብቃል')
                  : a.last
                    ? t('Last checked ', 'የመጨረሻ ማረጋገጫ ') + new Date(a.last).toLocaleTimeString()
                    : ''}
          </p>
        </>
      )}
      {a.session && a.issue && (
        <p role="alert" className="caution">
          {issueLabel(a.issue, t)}
        </p>
      )}
      {a.uid && (
        <>
          <ul className="sync-results">
            {a.links.map((l) => (
              <li key={l.id}>
                <strong>{l.id === 'settings' ? t('Preferences', 'ምርጫዎች') : l.title}</strong>
                <span role={accepted.includes(l.id) ? 'status' : undefined}>{status(l)}</span>
                {l.issue === 'conflict' && l.conflict !== undefined && (
                  <>
                    <Versions link={l} notice={items.find((n) => n.id === l.id)} />
                    <div className="buttons">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={a.busy || !online || !a.session}
                        onClick={() =>
                          setConfirm({
                            id: l.id,
                            version: l.conflict!,
                            sequence: l.seq,
                            keep: 'local',
                          })
                        }
                      >
                        {t('Keep this device', 'የመሣሪያውን አቆይ')}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={a.busy || !online || !a.session}
                        onClick={() =>
                          setConfirm({
                            id: l.id,
                            version: l.conflict!,
                            sequence: l.seq,
                            keep: 'cloud',
                          })
                        }
                      >
                        {l.other?.kind === 'erased'
                          ? t('Keep cloud empty', 'ክላውዱ ባዶ ይቆይ')
                          : t('Use cloud version', 'የክላውዱን ተጠቀም')}
                      </Button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
          <div className="buttons">
            <Button variant="outline" disabled={a.busy} onClick={() => setConfirm('logout')}>
              <LogOut />
              {t('Sign out', 'ውጣ')}
            </Button>
            {a.session && (
              <Button
                className="delete-cloud"
                variant="ghost"
                disabled={a.busy || !online}
                onClick={() => setConfirm('delete')}
              >
                {t('Delete cloud data', 'የክላውድ መረጃን ሰርዝ')}
              </Button>
            )}
          </div>
        </>
      )}
      <Dialog
        open={!!confirm}
        title={title}
        description={body}
        onClose={() => setConfirm(undefined)}
        close={t('Close', 'ዝጋ')}
      >
        {confirm === 'sync' && selected.length > 0 && (
          <ul className="sync-confirm">
            {selected.map((n) => (
              <li key={n.id}>
                {n.title}
                {backup && n.original ? ' · ' + readableBytes(n.original.size, t) : ''}
              </li>
            ))}
          </ul>
        )}
        <div className="buttons">
          <Button variant="outline" onClick={() => setConfirm(undefined)}>
            {t('Cancel', 'ተው')}
          </Button>
          <Button
            disabled={a.busy}
            variant={confirm === 'delete' ? 'destructive' : 'default'}
            onClick={() => void proceed()}
          >
            {confirm === 'delete' ? t('Delete permanently', 'ሙሉ በሙሉ ሰርዝ') : t('Confirm', 'አረጋግጥ')}
          </Button>
        </div>
      </Dialog>
    </section>
  )
}
