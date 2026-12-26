import { initializeApp, getApps, setLogLevel, type FirebaseOptions } from 'firebase/app'
import {
  browserPopupRedirectResolver,
  browserSessionPersistence,
  connectAuthEmulator,
  GoogleAuthProvider,
  getRedirectResult,
  signInWithRedirect,
  initializeAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth'
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDocs,
  getFirestore,
  runTransaction,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore/lite'
import {
  connectStorageEmulator,
  deleteObject,
  getBytes,
  getStorage,
  listAll,
  ref,
  uploadBytes,
} from 'firebase/storage'
import { clearSignIn, markSignIn, pendingSignIn, signInIssue, type SignInReturn } from './sign-in'
import { validateFile } from '../extract'
import { Envelope, SyncError, type Remote } from './model'

export type Config = FirebaseOptions & { emulator: boolean; redirectDomain?: string }
export type Session = { uid: string; email: string }
let singleton: ReturnType<typeof create> | undefined
export function connect(config: Config) {
  return (singleton ??= create(config))
}
function create(config: Config) {
  // Surface sanitized errors in Settings. Never print provider payloads.
  setLogLevel('silent')
  const { redirectDomain, ...options } = config
  const sameOrigin =
    !!redirectDomain &&
    location.host === redirectDomain &&
    (location.protocol === 'https:' || config.emulator)
  if (sameOrigin) options.authDomain = redirectDomain
  const app =
    getApps().find((x) => x.name === 'notice-account') || initializeApp(options, 'notice-account')
  const auth = initializeAuth(app, {
    persistence: browserSessionPersistence,
  })
  const store = getFirestore(app)
  const storage = config.storageBucket ? getStorage(app) : undefined
  if (storage) {
    storage.maxOperationRetryTime = 20000
    storage.maxUploadRetryTime = 90000
  }
  if (config.emulator) {
    if (
      !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) ||
      config.projectId !== 'demo-noticelens'
    )
      throw Error('local only')
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(store, '127.0.0.1', 8080)
    if (storage) connectStorageEmulator(storage, '127.0.0.1', 9199)
  }
  function records(uid: string) {
    if (!auth.currentUser || auth.currentUser.uid !== uid) throw new SyncError('permission')
    return collection(store, 'users', uid, 'records')
  }
  function files(uid: string, id: string) {
    records(uid)
    if (!storage) throw new SyncError('file')
    return ref(storage, 'users/' + uid + '/files/' + id)
  }
  async function removeFile(uid: string, id: string) {
    try {
      await deleteObject(files(uid, id))
    } catch (e) {
      if ((e as { code?: string }).code !== 'storage/object-not-found') throw new SyncError('file')
    }
  }
  let completion: Promise<SignInReturn> | undefined
  return {
    sameOrigin,
    // Run once before subscribing so a new Google login isn't mistaken for
    // a stale session after a previous offline sign-out.
    finishLogin(): Promise<SignInReturn> {
      if (!completion && sameOrigin && pendingSignIn()) {
        completion = getRedirectResult(auth, browserPopupRedirectResolver)
          .then((result): SignInReturn =>
            result?.user ? { uid: result.user.uid } : { issue: 'cancelled' },
          )
          .catch((error: unknown): SignInReturn => ({ issue: signInIssue(error) }))
          .finally(clearSignIn)
      }
      return completion ?? Promise.resolve({})
    },
    hasStorage: !!storage,
    subscribe(callback: (s: Session | null) => void) {
      return onAuthStateChanged(auth, (user) =>
        callback(user ? { uid: user.uid, email: user.email || '' } : null),
      )
    },
    async login(inTab: boolean) {
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      if (sameOrigin && inTab) {
        markSignIn()
        try {
          await signInWithRedirect(auth, provider, browserPopupRedirectResolver)
        } catch (error) {
          clearSignIn()
          throw error
        }
        return
      }
      await signInWithPopup(auth, provider, browserPopupRedirectResolver)
    },
    logout: () => signOut(auth),
    async fetchRecords(uid: string) {
      const snapshot = await getDocs(records(uid))
      const results: Remote[] = []
      for (const d of snapshot.docs) {
        const { changed: _, ...rest } = d.data()
        const parsed = Envelope.safeParse(rest)
        if (!parsed.success || parsed.data.uid !== uid) throw new SyncError('invalid')
        results.push({ id: d.id, ...parsed.data })
      }
      return results
    },
    async publish(uid: string, id: string, entry: Envelope, base: number) {
      const target = doc(records(uid), id)
      await runTransaction(store, async (tx) => {
        const current = await tx.get(target)
        const actual = current.exists() ? current.data().rev : 0
        if (actual !== base) throw new SyncError('conflict', actual)
        tx.set(target, { ...entry, changed: serverTimestamp() })
      })
    },
    async upload(uid: string, id: string, file: File) {
      const kind = await validateFile(file)
      const contentType = kind === 'pdf' ? 'application/pdf' : 'image/' + kind
      const target = files(uid, id)
      try {
        await uploadBytes(target, file, { contentType })
      } catch {
        // A committed upload can outlive an interrupted record write. Reuse
        // only a byte-for-byte match, never replace a different original.
        try {
          const existing = new Uint8Array(await getBytes(target, 12582912))
          const original = new Uint8Array(await file.arrayBuffer())
          if (
            existing.length === original.length &&
            existing.every((value, i) => value === original[i])
          )
            return
        } catch {}
        throw new SyncError('file')
      }
    },
    async download(uid: string, id: string, filename: string) {
      try {
        const raw = await getBytes(files(uid, id), 12582912)
        const kind = await validateFile(new File([raw], filename))
        return new File([raw], filename, {
          type: kind === 'pdf' ? 'application/pdf' : 'image/' + kind,
        })
      } catch {
        throw new SyncError('file')
      }
    },
    removeFile,
    async erase(uid: string) {
      const list = await getDocs(records(uid))
      if (!storage && list.docs.some((d) => !!d.data().filename)) throw new SyncError('file')
      if (storage) {
        const inventory = await listAll(files(uid, ''))
        for (const item of inventory.items) await deleteObject(item)
      }
      for (let i = 0; i < list.docs.length; i += 200) {
        const batch = writeBatch(store)
        for (const d of list.docs.slice(i, i + 200)) batch.delete(d.ref)
        await batch.commit()
      }
    },
  }
}
export type Cloud = ReturnType<typeof create>
