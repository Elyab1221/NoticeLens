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
      : t('Notifications are working on this device.', 'ማሳወቂያዎች በዚህ መሣሪያ ላይ እየሰሩ ነው።')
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
