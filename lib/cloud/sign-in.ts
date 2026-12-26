// Only expose specific recovery actions, never SDK error payloads or credentials.
export function signInIssue(error: unknown) {
  const code = (error as { code?: unknown } | null)?.code
  switch (code) {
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
export function pendingSignIn() {
  try {
    return sessionStorage.getItem(pendingKey) === 'pending'
  } catch {
    return false
  }
}
export function markSignIn() {
  try {
    sessionStorage.setItem(pendingKey, 'pending')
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
