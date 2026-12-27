'use client'
import { dateHeading } from '@/lib/calendar-dates'
import { sourceReference } from '@/lib/types'
import { useState } from 'react'
import { CalendarDays, NotebookPen, Plus, Quote } from 'lucide-react'
import { deadlineConflict } from '@/lib/timeline'
import { applicationDates, roadmap, withPlan, type Step, type SaveNotice } from '@/lib/opportunity'
import type { Fact, Notice, T } from '@/lib/types'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { useLanguage, EmptyState } from './common'

function stepTitle(step: Step, t: T) {
  if (step.personal) return step.personal.title
  if (step.kind === 'suggestion') return t('Review eligibility conditions', 'የብቁነት መስፈርቶችን ይመልከቱ')
  const q = step.fact?.quote || ''
  if (step.kind === 'check') return t('Verify this step', 'ይህን ደረጃ ያረጋግጡ')
  if (/personal statement|የግል መግለጫ/i.test(q)) return t('Personal statement', 'የግል መግለጫ')
  if (/transcript|የውጤት መግለጫ/i.test(q) && /recommendation|የምስክር ደብዳቤ/i.test(q))
    return t('Transcript and recommendation', 'የውጤት መግለጫና የምስክር ደብዳቤ')
  if (/transcript|የውጤት መግለጫ/i.test(q)) return t('Academic transcript', 'የውጤት መግለጫ')
  if (/recommendation letter|letter of recommendation|የምስክር ደብዳቤ/i.test(q))
    return t('Recommendation letter', 'የምስክር ደብዳቤ')
  if (/school id|student id|identity card|መታወቂያ/i.test(q)) return t('Identification', 'መታወቂያ')
  if (/application form|የማመልከቻ ቅጽ/i.test(q)) return t('Application form', 'የማመልከቻ ቅጽ')
  if (/submit (?:the |your )?application|ማመልከቻዎን ያስገቡ/i.test(q))
    return t('Application submission', 'ማመልከቻ ማስገባት')
  return step.fact?.kind === 'document'
    ? t('Prepare documents', 'ሰነዶችን ያዘጋጁ')
    : step.fact?.kind === 'instruction'
      ? t('Follow the instructions', 'መመሪያውን ይከተሉ')
      : t('Check the requirement', 'መስፈርቱን ያረጋግጡ')
}
export function ProgressLine({ total, done }: { total: number; done: number }) {
  const { t } = useLanguage()
  return total ? (
    <div className="progress-line">
      <progress value={done} max={total} aria-label={t('Preparation progress', 'የዝግጅት ሂደት')} />
      <span>
        {done} / {total} {t('completed', 'ተጠናቅቋል')}
      </span>
    </div>
  ) : (
    <span className="subtle">{t('No tasks yet', 'ገና ተግባር የለም')}</span>
  )
}
type Props = { notice: Notice; update: SaveNotice; disabled: boolean; saved: boolean }
function StepEditor({
  step,
  notice: n,
  update,
  disabled,
  saved,
  close,
}: Props & { step: Step | 'new'; close: () => void }) {
  const { t } = useLanguage()
  const creating = step === 'new'
  const personal = creating ? undefined : step.personal
  const [deleting, remove] = useState(false)
  const [title, name] = useState(personal?.title || '')
  const [description, describe] = useState(personal?.description || '')
  const [due, date] = useState(personal?.due || '')
  const [note, write] = useState(creating ? '' : step.note || '')
  const [error, setError] = useState(false)
  async function save() {
    const id = creating
      ? 'personal-' + Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
      : step.id
    const tasks = [...(n.opportunity?.personal || [])]
    const notes = (n.opportunity?.notes || []).filter((item) => item.id !== id)
    if (!deleting && note.trim()) notes.push({ id, text: note.trim() })
    if (creating || personal) {
      const task = { id, title: title.trim(), description: description.trim(), due }
      if (!deleting && !task.title) return
      if (creating) tasks.push(task)
      else {
        const index = tasks.findIndex((item) => item.id === id)
        if (index === -1) {
          setError(true)
          return
        }
        if (deleting) tasks.splice(index, 1)
        else tasks[index] = task
      }
    }
    const next = withPlan(n, { notes, personal: tasks })
    if (deleting) next.checked = n.checked.filter((key) => key !== id)
    if (await update(next, true)) close()
    else setError(true)
  }
  return (
    <Dialog
      open
      onClose={close}
      close={t('Close', 'ዝጋ')}
      title={
        deleting
          ? t('Delete personal task?', 'የግል ተግባሩ ይሰረዝ?')
          : creating
            ? t('Add personal task', 'የግል ተግባር ይጨምሩ')
            : personal
              ? t('Edit personal task', 'የግል ተግባር ያርትዑ')
              : t('Task notes', 'የተግባር ማስታወሻ')
      }
      description={
        deleting
          ? t('This removes the task and its notes.', 'ተግባሩና ማስታወሻዎቹ ይሰረዛሉ።')
          : creating
            ? t('Your own step, separate from the notice.', 'የእርስዎ ተግባር ከሰነዱ መስፈርት የተለየ ነው።')
            : stepTitle(step, t)
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        {!deleting && (
          <>
            {(creating || personal) && (
              <>
                <label className="field">
                  {t('Task title', 'የተግባር ርዕስ')}
                  <input
                    required
                    maxLength={140}
                    value={title}
                    onChange={(e) => name(e.target.value)}
                  />
                </label>
                <label className="field">
                  {t('Description (optional)', 'መግለጫ (አማራጭ)')}
                  <input
                    maxLength={500}
                    value={description}
                    onChange={(e) => describe(e.target.value)}
                  />
                </label>
                <label className="field">
                  {t('Personal deadline (Gregorian, optional)', 'የግል ቀነ ገደብ (እ.ኤ.አ.፣ አማራጭ)')}
                  <input
                    type="date"
                    min="1900-01-01"
                    max="2300-12-31"
                    value={due}
                    onChange={(e) => date(e.target.value)}
                  />
                </label>
              </>
            )}
            <label className="field">
              {t('My notes', 'የእኔ ማስታወሻ')}
              <textarea
                rows={3}
                maxLength={1500}
                value={note}
                onChange={(e) => write(e.target.value)}
              />
            </label>
          </>
        )}
        {error && (
          <p role="alert">
            {t('Unable to save. Reopen this task and try again.', 'ማስቀመጥ አልተቻለም። እንደገና ይሞክሩ።')}
          </p>
        )}
        <div className="buttons mt-4">
          <Button
            type="submit"
            disabled={disabled || (!deleting && (creating || !!personal) && !title.trim())}
            variant={deleting ? 'destructive' : 'default'}
          >
            {deleting
              ? t('Delete permanently', 'ሙሉ በሙሉ ሰርዝ')
              : !saved
                ? t('Save with notice offline', 'ከሰነዱ ጋር ያስቀምጡ')
                : t('Save changes', 'ለውጦቹን ያስቀምጡ')}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => (deleting ? remove(false) : close())}
          >
            {t('Cancel', 'ተው')}
          </Button>
          {personal && !deleting && (
            <Button variant="ghost" type="button" onClick={() => remove(true)}>
              {t('Delete task', 'ተግባር ሰርዝ')}
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  )
}
export function ActionChecklist(
  props: Props & {
    select: (f: Fact) => void
    toggle: (id: string) => void
    go: (s: string) => void
  },
) {
  const { notice: n, disabled, toggle, select, go } = props
  const { t } = useLanguage()
  const [editing, edit] = useState<Step | 'new'>()
  const steps = roadmap(n)
  const dates = applicationDates(n)
  const disputed = deadlineConflict(n)
  const sample = n.id === 'example'
  const labels = {
    suggestion: t('Suggested step', 'የተጠቆመ ተግባር'),
    optional: t('Optional in notice', 'በሰነዱ አማራጭ'),
    required: t('Required by notice', 'በሰነዱ የተጠየቀ'),
    check: t('Check requirement', 'መስፈርቱን ያረጋግጡ'),
    personal: t('Personal', 'የግል'),
  }
  return (
    <section className="roadmap">
      <h2>{t('Application roadmap', 'የማመልከቻ ዕቅድ')}</h2>
      <ProgressLine total={steps.length} done={steps.filter((s) => s.done).length} />
      {(!!dates.length || disputed) && (
        <button
          className={disputed ? 'citation check-dates' : 'citation'}
          onClick={() => go('dates')}
        >
          <CalendarDays />
          {!disputed && dates.length === 1
            ? t('Deadline', 'ቀነ ገደብ') + ' · ' + dateHeading(dates[0].value, t)
            : t('Multiple deadlines · Check dates', 'ብዙ ቀነ ገደቦች አሉ። ቀናትን ያረጋግጡ')}
        </button>
      )}
      {!steps.length && (
        <EmptyState title={t('No clear tasks found', 'ግልጽ ተግባር አልተገኘም')}>
          {t('Review the source or add your own next step.', 'ዋናውን ሰነድ ይመልከቱ ወይም የራስዎን ተግባር ያክሉ።')}
        </EmptyState>
      )}
      {steps.map((s, index) => {
        const description =
          s.kind === 'suggestion'
            ? t(
                'Compare your details with the eligibility conditions before you apply.',
                'ከማመልከትዎ በፊት የእርስዎን መረጃ ከመስፈርቶቹ ጋር ያወዳድሩ።',
              )
            : s.fact?.quote || s.personal?.description
        return (
          <div key={s.id} className={'task ' + (s.done ? 'done' : '')}>
            <label>
              <input
                type="checkbox"
                checked={s.done}
                disabled={disabled}
                onChange={() => toggle(s.id)}
              />
              <span>
                <strong>
                  {index + 1}. {stepTitle(s, t)}
                </strong>
                {description && (
                  <span lang={s.fact && s.kind !== 'suggestion' ? n.language : undefined}>
                    {description}
                  </span>
                )}
              </span>
            </label>
            {s.due && (
              <p className="task-due">
                {t('Due', 'ቀነ ገደብ')} · {dateHeading(s.due, t)}
              </p>
            )}
            {s.note && (
              <p className="task-note">
                {t('My notes', 'የእኔ ማስታወሻ')} · {s.note}
              </p>
            )}
            <div>
              <span>{labels[s.kind]}</span>
              {s.fact && (
                <button onClick={() => select(s.fact!)}>
                  <Quote />
                  {sourceReference(n, s.fact.page, t)}
                </button>
              )}
              {s.kind === 'suggestion' && (
                <button onClick={() => go('eligibility')}>
                  {t('Check eligibility', 'ብቁነት ይፈትሹ')}
                </button>
              )}
              {!sample && (
                <button disabled={disabled} onClick={() => edit(s)}>
                  <NotebookPen />
                  {s.personal
                    ? t('Edit', 'ያርትዑ')
                    : s.note
                      ? t('Edit note', 'ያርትዑ')
                      : t('Add note', 'ማስታወሻ ጨምር')}
                </button>
              )}
            </div>
          </div>
        )
      })}
      {!sample && (
        <Button
          className="mt-4"
          variant="outline"
          onClick={() => edit('new')}
          disabled={disabled || (n.opportunity?.personal?.length || 0) >= 100}
        >
          <Plus />
          {t('Add personal task', 'የግል ተግባር ይጨምሩ')}
        </Button>
      )}
      {editing && <StepEditor {...props} step={editing} close={() => edit(undefined)} />}
    </section>
  )
}
