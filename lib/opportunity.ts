import { compact } from './analysis'
import { criteriaFor, type ResponseItem } from './eligibility'
import { isClosingDate } from './reminders'
import { keyOf, tasksOf, type Fact, type Notice, type T } from './types'

export const stages = ['saved', 'reviewing', 'preparing', 'ready', 'submitted', 'archived'] as const
export type Stage = (typeof stages)[number]
export type PersonalTask = { id: string; title: string; description?: string; due?: string }
export type Opportunity = {
  stage?: Stage
  responses?: ResponseItem[]
  notes?: { id: string; text: string }[]
  personal?: PersonalTask[]
}
export type SaveNotice = (n: Notice, persist?: boolean) => Promise<boolean>
export function stageLabels(t: T): Record<Stage, string> {
  return {
    saved: t('Saved', 'ተቀምጧል'),
    reviewing: t('Reviewing', 'በመገምገም ላይ'),
    preparing: t('Preparing application', 'ማመልከቻ በማዘጋጀት ላይ'),
    ready: t('Ready to submit', 'ለማስገባት ዝግጁ'),
    submitted: t('Submitted', 'ገብቷል'),
    archived: t('Archived', 'በማኅደር የተቀመጠ'),
  }
}
export const withPlan = (notice: Notice, change: Opportunity): Notice => ({
  ...notice,
  opportunity: { ...notice.opportunity, ...change },
})
export function institutionOf(n: Notice) {
  const identified = n.facts.find(
    (f) =>
      f.kind === 'institution' &&
      f.value &&
      f.quote.includes(f.value) &&
      compact(n.pages[f.page - 1]?.text || '').includes(compact(f.quote)),
  )
  if (identified) return identified.value
  // Only use a standalone organization heading, never the name of the AI provider.
  return n.pages[0]?.text
    .split('\n')
    .slice(0, 4)
    .map(compact)
    .find(
      (line) =>
        line.length < 115 &&
        /^(?:[A-Z][\p{L}’'&.-]*(?: (?:of|and|[A-Z][\p{L}’'&.-]*)){0,8} (?:University|College|Foundation|Institute|School)|[\u1200-\u137f ]+ (?:ዩኒቨርሲቲ|ኮሌጅ|ትምህርት ቤት))$/u.test(
          line,
        ),
    )
}
export function applicationDates(n: Notice) {
  const values = new Map<string, Fact>()
  for (const f of n.facts)
    if (
      f.iso &&
      isClosingDate(f) &&
      compact(n.pages[f.page - 1]?.text || '').includes(compact(f.quote))
    )
      values.set(f.iso, f)
  return [...values.values()].sort((a, b) => a.iso!.localeCompare(b.iso!))
}
export type Step = {
  id: string
  kind: 'required' | 'optional' | 'check' | 'suggestion' | 'personal'
  fact?: Fact
  personal?: PersonalTask
  due?: string
  note?: string
  done: boolean
}
export function roadmap(n: Notice): Step[] {
  const notes = new Map(n.opportunity?.notes?.map((x) => [x.id, x.text]))
  const checked = new Set(n.checked)
  const result: Step[] = []
  function add(step: Omit<Step, 'done' | 'note'>) {
    result.push({ ...step, note: notes.get(step.id), done: checked.has(step.id) })
  }
  const first = criteriaFor(n)[0]
  if (first && n.id !== 'example')
    add({ id: 'review-eligibility', kind: 'suggestion', fact: first.fact })
  const tasks = tasksOf(n)
  const rank = (f: Fact) => (f.kind === 'document' ? 0 : f.kind === 'instruction' ? 2 : 1)
  for (const f of tasks.sort((a, b) => rank(a) - rank(b))) {
    const explicit =
      /\b(required|must|mandatory|shall|submit|bring|complete|apply|attach|upload|register|provide)\b|ይገባል|አለባቸው|ያቅርቡ|ያስገቡ/i.test(
        f.quote,
      )
    const date = n.facts.find((d) => keyOf(d) === keyOf(f) && isClosingDate(d))
    add({
      id: keyOf(f),
      fact: f,
      kind: f.optional ? 'optional' : explicit && !n.pages[f.page - 1]?.ocr ? 'required' : 'check',
      due: date?.value,
    })
  }
  for (const p of n.opportunity?.personal || [])
    add({ id: p.id, kind: 'personal', personal: p, due: p.due })
  return result
}
export function progress(n: Notice) {
  const steps = roadmap(n)
  const done = steps.filter((step) => step.done).length
  return { total: steps.length, done, remaining: steps.length - done }
}
export function summaryCounts(items: Notice[]) {
  const active = items.filter(
    (n) => !['submitted', 'archived'].includes(n.opportunity?.stage || 'saved'),
  )
  return {
    total: items.length,
    inProgress: active.filter((n) => n.opportunity?.stage && n.opportunity.stage !== 'saved')
      .length,
    remaining: active.reduce((count, n) => count + progress(n).remaining, 0),
  }
}
