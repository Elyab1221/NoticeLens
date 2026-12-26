// Only expose specific recovery actions, never SDK error payloads or credentials.
export function signInIssue(error: unknown) {
  const code = (error as { code?: unknown } | null)?.code
  switch (code) {
    case 'auth/operation-not-supported-in-this-environment':
    case 'auth/cordova-not-ready':
      return 'unsupported'
    case 'auth/popup-blocked':
      return 'popup-blocked'
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/redirect-cancelled-by-user':
    case 'auth/user-cancelled':
      return 'cancelled'
    case 'auth/web-storage-unsupported':
    case 'auth/unsupported-persistence-type':
      return 'session-storage'
    case 'auth/unauthorized-domain':
    case 'auth/invalid-continue-uri':
      return 'domain'
    case 'auth/network-request-failed':
    case 'auth/timeout':
      return 'auth-network'
    case 'auth/operation-not-allowed':
    case 'auth/auth-domain-config-required':
    case 'auth/invalid-api-key':
    case 'auth/app-not-authorized':
    case 'auth/configuration-not-found':
      return 'configuration'
    case 'auth/user-disabled':
      return 'account-disabled'
    case 'auth/too-many-requests':
      return 'rate-limited'
    default:
      return 'signin'
  }
}
export type SignInIssue = ReturnType<typeof signInIssue>
export type SignInReturn = { uid?: string; issue?: SignInIssue }

// A tab-local flag only tells us to finish the flow. The SDK verifies the
// actual user. No OAuth result, token, email or document is stored here.
const pendingKey = 'nl:google-return'
export type LoginEnvironment = 'popup' | 'redirect' | 'embedded'

// Embedded webviews can reject Google OAuth entirely. Do not request
// credentials inside a known embedded browser or try to spoof its identity.
export function loginEnvironment(
  agent: string,
  standalone: boolean,
  mobile: boolean,
): LoginEnvironment {
  if (/Telegram|WhatsApp|FBAN|FBAV|Instagram|; wv\)|\bWebView\b/i.test(agent)) return 'embedded'
  return standalone || mobile || /iPhone|iPad|iPod|Android|Mobile/i.test(agent)
    ? 'redirect'
    : 'popup'
}

export function canFallback(issue: SignInIssue, redirectAvailable: boolean) {
  return redirectAvailable && (issue === 'popup-blocked' || issue === 'unsupported')
}

// Store only an internal NoticeLens route. This value never becomes a URL,
// and cannot carry a query string, a token, or a redirect to another host.
export function safeDestination(hash: string) {
  return /^#(?:home|overview|opportunities|notices|new|planner|offline|settings|notice|reminders)(?:\/[\w-]{1,80}){0,3}$/i.test(
    hash,
  )
    ? hash
    : '#home'
}
export function signInDestination() {
  try {
    const marker = sessionStorage.getItem(pendingKey)
    if (marker === 'pending') return '#settings' // Previous versions only signed in here.
    if (marker?.startsWith('pending:')) return safeDestination(marker.slice(8))
  } catch {
    // Guest mode does not need session storage.
  }
}
export function pendingSignIn() {
  return !!signInDestination()
}
export function markSignIn() {
  try {
    sessionStorage.setItem(pendingKey, 'pending:' + safeDestination(location.hash))
    if (pendingSignIn()) return
  } catch {
    /* Report a recoverable problem before navigating away. */
  }
  throw Object.assign(new Error('Session storage unavailable'), {
    code: 'auth/web-storage-unsupported',
  })
}
export function clearSignIn() {
  try {
    sessionStorage.removeItem(pendingKey)
  } catch {
    /* The marker never grants access. */
  }
}

export function mayRestore(uid: string, viewer: string, completed: SignInReturn) {
  return uid === viewer || uid === completed.uid
}
