import { sleep } from 'workflow'

async function wakeDevice(endpoint: string) {
  'use step'
  const { sendWake } = await import('../lib/push-server')
  try {
    return await sendWake(endpoint)
  } catch {
    // A temporary push service failure should not cancel the later reminders.
    return true
  }
}

export async function deliverReminders(endpoint: string, times: number[]) {
  'use workflow'
  for (const at of times) {
    if (at > Date.now()) await sleep(new Date(at))
    if (Date.now() - at > 3600000) continue
    if (!(await wakeDevice(endpoint))) break
  }
}
