'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, queueSelection, setting, setSetting } from '@/lib/database'
import type { Cloud, Session } from '@/lib/cloud/firebase'
import type { Preferences, SyncIssue } from '@/lib/cloud/model'
import { reconcile, eraseRemote, issueOf, type Decision } from '@/lib/cloud/sync'

type AccountIssue = SyncIssue | 'signin' | 'configuration' | 'storage' | 'domain'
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
  const active = useRef(false)
  const rerun = useRef(false)
  const uid = session?.uid || viewer
  useEffect(() => {
    setViewer(setting('viewer'))
  }, [])
  // An offline sign-out can happen before the SDK loads. Hide the copy
  // immediately in every tab and discard any old session on reconnect.
  useEffect(() => {
    function syncTabs(event: StorageEvent) {
      if (event.key !== null && event.key !== 'nl:viewer') return
      if (!uid || event.newValue === uid) return
      setSession(null)
      setViewer('')
      if (cloud) void cloud.logout().catch(() => fail('signin'))
    }
    window.addEventListener('storage', syncTabs)
    return () => window.removeEventListener('storage', syncTabs)
  }, [cloud, uid])
  const initialize = settings || !!viewer || !!cloud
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
    let restoring = true
    return cloud.subscribe((user) => {
      if (restoring && user && user.uid !== setting('viewer')) {
        restoring = false
        void cloud.logout().catch(() => setState('failed'))
        return
      }
      restoring = false
      setState('available')
      if (user) {
        setViewer(user.uid)
        setSetting('viewer', user.uid)
      }
      setSession(user)
      completed(undefined)
      fail(undefined)
    })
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
      if (!cloud || !session || !online) return
      if (active.current) {
        rerun.current = true
        return
      }
      active.current = true
      setBusy(true)
      fail(undefined)
      try {
        const result = await reconcile(cloud, session.uid, decision)
        if (result.problem) fail(result.problem)
        else completed(Date.now())
      } catch (e) {
        fail(issueOf(e))
      } finally {
        active.current = false
        setBusy(false)
        if (rerun.current) {
          rerun.current = false
          refresh((x) => x + 1)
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
  async function login() {
    if (!cloud || active.current || !online) return
    setBusy(true)
    fail(undefined)
    setErased(false)
    try {
      await cloud.login()
    } catch (e) {
      fail((e as { code?: string })?.code === 'auth/unauthorized-domain' ? 'domain' : 'signin')
    } finally {
      setBusy(false)
    }
  }
  async function logout() {
    if (active.current) return false
    try {
      await cloud?.logout()
      setSetting('viewer', '')
      setViewer('')
      setSession(null)
      fail(undefined)
      setErased(false)
      completed(undefined)
      return true
    } catch {
      fail('signin')
      return false
    }
  }
  async function erase() {
    if (!session || !cloud || !online || active.current) return false
    setBusy(true)
    active.current = true
    fail(undefined)
    try {
      await eraseRemote(cloud, session.uid)
      setErased(true)
      return true
    } catch (e) {
      fail(issueOf(e))
      return false
    } finally {
      active.current = false
      setBusy(false)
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
