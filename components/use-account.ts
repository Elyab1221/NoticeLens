'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, queueSelection, setting, setSetting } from '@/lib/database'
import type { Cloud, Session } from '@/lib/cloud/firebase'
import {
  clearSignIn,
  mayRestore,
  signInDestination,
  loginEnvironment,
  canFallback,
  type LoginEnvironment,
  signInIssue,
  type SignInIssue,
} from '@/lib/cloud/sign-in'
import type { Preferences, SyncIssue } from '@/lib/cloud/model'
import { reconcile, eraseRemote, issueOf, type Decision } from '@/lib/cloud/sync'

type AccountIssue = SyncIssue | SignInIssue | 'storage' | 'logout'
export function useAccount(online: boolean, settings: boolean) {
  const [viewer, setViewer] = useState('')
  const [session, setSession] = useState<Session | null>(null)
  const [cloud, attach] = useState<Cloud>()
  const [state, setState] = useState<'idle' | 'loading' | 'available' | 'missing' | 'failed'>(
    'idle',
  )
  const [busy, setBusy] = useState(false)
  const [issue, fail] = useState<AccountIssue>()
  const [last, completed] = useState<number>()
  const [erased, setErased] = useState(false)
  const [retry, refresh] = useState(0)
  const active = useRef<Promise<unknown> | null>(null)
  const signingOut = useRef(false)
  const leaving = useRef(false)
  const signingIn = useRef(false)
  const [accountOpen, showAccount] = useState(false)
  const [returning, setReturning] = useState(false)
  const [environment, setEnvironment] = useState<LoginEnvironment>('popup')
  const rerun = useRef(false)
  const uid = session?.uid || viewer
  useEffect(() => {
    setViewer(setting('viewer'))
    const destination = signInDestination()
    if (destination) {
      setReturning(true)
      if (!location.hash) location.replace(destination)
      if ((location.hash || destination) !== '#settings') showAccount(true)
    }
    setEnvironment(
      loginEnvironment(
        navigator.userAgent,
        matchMedia('(display-mode: standalone)').matches ||
          !!(navigator as Navigator & { standalone?: boolean }).standalone,
        typeof window.open !== 'function' ||
          matchMedia('(pointer: coarse)').matches ||
          (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1),
      ),
    )
    // Back can restore the sign-in page from the browser's page cache,
    // including the busy state from when the navigation began.
    const restored = (event: PageTransitionEvent) => {
      if (!event.persisted || !leaving.current) return
      leaving.current = false
      signingIn.current = false
      clearSignIn()
      setBusy(false)
      fail('cancelled')
    }
    window.addEventListener('pageshow', restored)
    return () => window.removeEventListener('pageshow', restored)
  }, [])
  // An offline sign-out can happen before the SDK loads. Hide the copy
  // immediately in every tab and discard any old session on reconnect.
  useEffect(() => {
    function syncTabs(event: StorageEvent) {
      if (event.key !== null && event.key !== 'nl:viewer') return
      if (!uid || event.newValue === uid) return
      setSession(null)
      setViewer('')
      if (cloud) void cloud.logout().catch(() => fail('logout'))
    }
    window.addEventListener('storage', syncTabs)
    return () => window.removeEventListener('storage', syncTabs)
  }, [cloud, uid])
  const initialize = settings || accountOpen || returning || !!viewer || !!cloud
  useEffect(() => {
    if (!initialize || !online || cloud) return
    let disposed = false
    setState('loading')
    async function open() {
      try {
        const response = await fetch('/api/account', { cache: 'no-store', redirect: 'error' })
        if (!response.ok) throw Error()
        const config = await response.json()
        if (disposed) return
        if (!config) {
          setState('missing')
          return
        }
        const { connect } = await import('@/lib/cloud/firebase')
        if (!disposed) attach(connect(config))
      } catch {
        if (!disposed) setState('failed')
      }
    }
    void open()
    return () => {
      disposed = true
    }
  }, [initialize, online, cloud, retry])
  useEffect(() => {
    if (!cloud) return
    let disposed = false
    let unsubscribe: (() => void) | undefined
    void cloud
      .finishLogin()
      .then((result) => {
        if (disposed) return
        setReturning(false)
        let restoring = true
        unsubscribe = cloud.subscribe((user) => {
          const first = restoring
          restoring = false
          if (first && user && !mayRestore(user.uid, setting('viewer'), result)) {
            void cloud.logout().catch(() => setState('failed'))
            return
          }
          setState('available')
          if (user) {
            setViewer(user.uid)
            setSetting('viewer', user.uid)
          }
          setSession(user)
          completed(undefined)
          fail(first && !user ? result.issue : undefined)
        })
      })
      .catch(() => {
        if (!disposed) setState('failed')
      })
    return () => {
      disposed = true
      unsubscribe?.()
    }
  }, [cloud])
  const data = useLiveQuery(async () => {
    if (!uid) return []
    try {
      return await db.links.where('uid').equals(uid).toArray()
    } catch {
      return []
    }
  }, [uid])
  const links = (data || []).filter((link) => link.uid === uid)
  const pending = links.filter((l) => l.pending)
  const queue = pending.map((l) => l.id + '-' + l.seq).join(',')
  const run = useCallback(
    async (decision?: Decision) => {
      if (!cloud || !session || !online || signingOut.current) return
      if (active.current) {
        rerun.current = true
        return
      }
      setBusy(true)
      fail(undefined)
      try {
        const task = reconcile(cloud, session.uid, decision)
        active.current = task
        const result = await task
        if (result.problem) fail(result.problem)
        else completed(Date.now())
      } catch (e) {
        fail(issueOf(e))
      } finally {
        active.current = null
        if (!signingOut.current) setBusy(false)
        if (rerun.current) {
          rerun.current = false
          if (!signingOut.current) refresh((x) => x + 1)
        }
      }
    },
    [cloud, session, online],
  )
  useEffect(() => {
    if (!session || !online) return
    const timer = setTimeout(() => void run(), queue ? 450 : 150)
    const pull = () => {
      if (document.visibilityState === 'visible') void run()
    }
    const poll = setInterval(pull, 120000)
    window.addEventListener('focus', pull)
    return () => {
      clearTimeout(timer)
      clearInterval(poll)
      window.removeEventListener('focus', pull)
    }
  }, [session, online, queue, run, retry, settings])
  async function login(inTab: boolean, allowRedirect: boolean) {
    if (
      !cloud ||
      session ||
      state !== 'available' ||
      active.current ||
      busy ||
      !online ||
      signingIn.current ||
      environment === 'embedded'
    )
      return
    // The ref also guards rapid clicks before React renders the disabled state.
    signingIn.current = true
    const redirect = allowRedirect && cloud.sameOrigin
    leaving.current = inTab && redirect
    setBusy(true)
    fail(undefined)
    setErased(false)
    try {
      try {
        await cloud.login(leaving.current)
      } catch (e) {
        // A deliberate close is a cancellation, never permission to navigate.
        if (leaving.current || !canFallback(signInIssue(e), redirect)) throw e
        leaving.current = true
        await cloud.login(true)
      }
    } catch (e) {
      leaving.current = false
      fail(signInIssue(e))
    } finally {
      signingIn.current = false
      setBusy(false)
    }
  }
  async function logout() {
    if (signingOut.current) return false
    signingOut.current = true
    setBusy(true)
    try {
      // Focus or the Settings timer can start a sync in the same turn as
      // Confirm, before the button renders disabled. Keep the sign-out.
      // Sync handles its own errors and failed uploads stay queued locally.
      if (active.current) await active.current.catch(() => undefined)
      await cloud?.logout()
      setSetting('viewer', '')
      setViewer('')
      setSession(null)
      fail(undefined)
      setErased(false)
      completed(undefined)
      return true
    } catch {
      fail('logout')
      return false
    } finally {
      signingOut.current = false
      setBusy(false)
    }
  }
  async function erase() {
    if (!session || !cloud || !online || active.current || signingOut.current) return false
    setBusy(true)
    fail(undefined)
    try {
      active.current = eraseRemote(cloud, session.uid)
      await active.current
      setErased(true)
      return true
    } catch (e) {
      fail(issueOf(e))
      return false
    } finally {
      active.current = null
      if (!signingOut.current) setBusy(false)
    }
  }
  async function select(ids: string[], backup: boolean, prefs?: Preferences) {
    if (!uid) return false
    try {
      await queueSelection(uid, ids, backup, prefs)
      setErased(false)
      return true
    } catch {
      fail('storage')
      return false
    }
  }
  return {
    uid,
    session,
    links,
    pending,
    busy,
    state,
    issue,
    last,
    erased,
    login,
    accountOpen,
    showAccount,
    environment,
    returning,
    sameOrigin: !!cloud?.sameOrigin,
    logout,
    erase,
    run,
    select,
    prefs: links.find((x) => x.id === 'settings')?.prefs,
    configuredStorage: !!cloud?.hasStorage,
    retry: () => refresh((x) => x + 1),
  }
}
export type Account = ReturnType<typeof useAccount>
