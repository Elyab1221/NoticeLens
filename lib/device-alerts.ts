import type { T } from './types'
import { dueLabel, localDay, type Reminder } from './reminders'

export type Permission = NotificationPermission | 'unsupported'

export function notificationPermission(): Permission {
  try {
    if (window.isSecureContext && typeof Notification?.requestPermission === 'function')
      return Notification.permission
  } catch {
    // Some privacy modes hide or block the Notifications API.
  }
  return 'unsupported'
}

// The site permission can change in browser controls while the original
// request is still open. Listen for either outcome, and clean up the loser.
export async function requestDevicePermission() {
  const current = notificationPermission()
  if (current !== 'default') return current
  const prompt = Notification.requestPermission()
  if (!navigator.permissions) return prompt
  let watching: PermissionStatus | undefined
  let closed = false
  let changed: () => void
  const update = new Promise<NotificationPermission>((resolve) => {
    changed = () => {
      const value = notificationPermission()
      if (value === 'granted' || value === 'denied') resolve(value)
    }
    void navigator.permissions
      .query({ name: 'notifications' })
      .then((state) => {
        if (closed) return
        watching = state
        state.addEventListener('change', changed)
        changed()
      })
      .catch(() => {})
  })
  try {
    return await Promise.race([prompt, update])
  } finally {
    closed = true
    watching?.removeEventListener('change', changed!)
  }
}

export async function notifyDevice(t: T, reminders?: Reminder[]) {
  const first = reminders?.[0]
  const single = reminders?.length === 1 ? first : undefined
  const title = first
    ? t('NoticeLens · Deadline reminder', 'NoticeLens · የቀነ ገደብ ማስታወሻ')
    : t('NoticeLens · Test notification', 'NoticeLens · የሙከራ ማሳወቂያ')
  const body = single
    ? dueLabel(single.iso, localDay(new Date()), t) +
      ' · ' +
      (single.task
        ? t('Open your planner to review the task.', 'የተግባር ዝርዝሩን ይክፈቱ።')
        : t('Open the saved notice to check the details.', 'ዝርዝሩን ለማየት የተቀመጠውን ሰነድ ይክፈቱ።'))
    : first
      ? t(
          'You have ' + reminders.length + ' deadline reminders to review.',
          'የሚታዩ ' + reminders.length + ' የቀነ ገደብ ማስታወሻዎች አሉ።',
        )
      : t('This is a NoticeLens test alert.', 'ይህ የNoticeLens የሙከራ ማሳወቂያ ነው።')
  const target = single
    ? single.task
      ? 'planner'
      : 'notice/' + single.notice.id + '/dates'
    : first
      ? 'reminders'
      : 'settings/reminders'
  const options: NotificationOptions = {
    body,
    icon: '/icon-192.png',
    tag: first ? 'nl-deadline-' + (single?.notice.id || 'group') : 'nl-test',
    data: { target },
  }
  const reg = await navigator.serviceWorker?.getRegistration()
  if (reg?.active && typeof reg.showNotification === 'function') {
    await reg.showNotification(title, options)
  } else {
    // Desktop fallback, including local development without a registered worker.
    const alert = new Notification(title, options)
    alert.onclick = () => {
      window.focus()
      location.hash = target
      alert.close()
    }
  }
}
