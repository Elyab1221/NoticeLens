'use client'
import { marker } from '@/lib/layout'
import { sourceReference } from '@/lib/types'
import { useState } from 'react'
import { CheckCircle2, CircleHelp, CircleMinus, Quote } from 'lucide-react'
import {
  compare,
  criteriaFor,
  resultLabel,
  type Criterion,
  type ResponseItem,
} from '@/lib/eligibility'
import type { Notice, Fact, T } from '@/lib/types'
import { withPlan, type SaveNotice } from '@/lib/opportunity'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { useLanguage, EmptyState } from './common'

function explanation(c: Criterion, value: string, t: T) {
  const status = compare(c, value)
  if (c.review)
    return t(
      'Verify the wording and any exceptions in the original. This condition cannot be compared automatically.',
      'ዋናውን ጽሑፍና ልዩ ሁኔታዎችን ያረጋግጡ። ይህን መስፈርት በራስ ሰር ማነጻጸር አይቻልም።',
    )
  if (!value) return t('No information provided.', 'መረጃ አልተሰጠም።')
  if (status === 'unknown')
    return t(
      'Check the value and use the same scale as the notice.',
      'ዋጋውን ያረጋግጡ። በማስታወቂያው ያለውን የውጤት መለኪያ ይጠቀሙ።',
    )
  if (c.field === 'gpa' || c.field === 'percent')
    return (
      value +
      (status === 'meets'
        ? t(' is at or above the published minimum of ', ' የተጠየቀውን ዝቅተኛ ውጤት ያሟላል። ዝቅተኛ ውጤት ')
        : t(' is below the published minimum of ', ' ከተጠየቀው ዝቅተኛ ውጤት ያንሳል። ዝቅተኛ ውጤት ')) +
      c.expected +
      (c.field === 'percent' ? '%' : '')
    )
  if (c.field === 'statement')
    return status === 'meets'
      ? t('You confirmed this condition applies to you.', 'ይህን መስፈርት እንደሚያሟሉ አረጋግጠዋል።')
      : t('You indicated this condition does not apply to you.', 'ይህን መስፈርት እንደማያሟሉ ገልጸዋል።')
  return status === 'meets'
    ? t('Your current level matches the stated level.', 'የአሁኑ የትምህርት ደረጃዎ ከተጠየቀው ጋር ይዛመዳል።')
    : t('Your current level differs from the stated level.', 'የአሁኑ የትምህርት ደረጃዎ ከተጠየቀው ይለያል።')
}
function StudentField({
  criterion: c,
  value,
  change,
}: {
  criterion: Criterion
  value: string
  change: (v: string) => void
}) {
  const { t } = useLanguage()
  if (c.review) return null
  if (c.field === 'gpa' || c.field === 'grade' || c.field === 'percent')
    return (
      <label className="field">
        {c.field === 'percent'
          ? t('Your average for the listed subjects (%)', 'ለተጠቀሱት ትምህርቶች ያለዎት አማካይ ውጤት (%)')
          : c.field === 'gpa'
            ? t('Your GPA on the same scale', 'የእርስዎ አማካይ ውጤት በተመሳሳይ መለኪያ')
            : t('Your current grade', 'የአሁኑ የክፍል ደረጃዎ')}
        <input
          inputMode={c.field === 'grade' ? 'numeric' : 'decimal'}
          autoComplete="off"
          type="text"
          maxLength={8}
          placeholder={t('Optional', 'አማራጭ')}
          value={value}
          onChange={(e) => change(e.target.value)}
        />
      </label>
    )
  const level = c.field === 'level'
  return (
    <label className="field">
      {level
        ? t('Your current study level', 'የአሁኑ የትምህርት ደረጃዎ')
        : t('Does this describe you?', 'ይህን መስፈርት ያሟላሉ?')}
      <select value={value} onChange={(e) => change(e.target.value)}>
        <option value="">{t('Not provided', 'አልተገለጸም')}</option>
        {level ? (
          <>
            <option value="school">{t('School student', 'የትምህርት ቤት ተማሪ')}</option>
            <option value="undergraduate">{t('Undergraduate', 'የመጀመሪያ ዲግሪ')}</option>
            <option value="postgraduate">{t('Postgraduate', 'ከመጀመሪያ ዲግሪ በኋላ')}</option>
            <option value="none">{t('Not enrolled', 'አልተመዘገብኩም')}</option>
          </>
        ) : (
          <>
            <option value="yes">{t('Yes', 'አዎ')}</option>
            <option value="no">{t('No', 'አይ')}</option>
          </>
        )}
      </select>
    </label>
  )
}
export function EligibilityPanel({
  notice: n,
  select,
  update,
  disabled,
  saved,
}: {
  notice: Notice
  select: (f: Fact) => void
  update: SaveNotice
  disabled: boolean
  saved: boolean
}) {
  const { t } = useLanguage()
  const criteria = criteriaFor(n)
  const [draft, setDraft] = useState<ResponseItem[]>()
  const [confirm, setConfirm] = useState(false)
  const [success, setSuccess] = useState(false)
  const entries = new Map((draft ?? n.opportunity?.responses)?.map((i) => [i.key, i.value]))
  const sample = n.id === 'example'
  async function save(clear = false) {
    const responses = clear
      ? []
      : criteria
          .filter((c) => !c.review && entries.get(c.key)?.trim())
          .map((c) => ({ key: c.key, value: entries.get(c.key)!.trim() }))
    if (await update(withPlan(n, { responses }), true)) {
      setDraft(undefined)
      setSuccess(true)
      setConfirm(false)
    }
  }
  return (
    <section className="eligibility">
      <h2>{t('Eligibility check', 'የብቁነት ምዘና')}</h2>
      <p className="subtle">
        {t(
          'Compare each published condition with your details. This is a self-check, not an official decision or a guarantee of selection.',
          'መረጃዎን ከተገለጹት መስፈርቶች ጋር ያነጻጽሩ። ይህ የግል ምዘና ብቻ ነው። ይፋዊ ውሳኔ ወይም የመመረጥ ዋስትና አይሰጥም።',
        )}
      </p>
      {!criteria.length ? (
        <EmptyState title={t('No eligibility conditions found', 'የብቁነት መስፈርቶች አልተገኙም')}>
          {t(
            'Check the original or contact the provider before applying.',
            'ከማመልከትዎ በፊት ዋናውን ሰነድ ያንብቡ ወይም ሰጪውን ያነጋግሩ።',
          )}
        </EmptyState>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          {criteria.map((c, i) => {
            const value = entries.get(c.key) || ''
            const state = compare(c, value)
            const Icon =
              state === 'meets' ? CheckCircle2 : state === 'fails' ? CircleMinus : CircleHelp
            return (
              <fieldset className="criterion" key={c.key}>
                <legend>
                  <span>{i + 1}.</span> {c.condition.replace(marker, '')}
                </legend>
                <button type="button" className="citation" onClick={() => select(c.fact)}>
                  <Quote />
                  <span>
                    {c.condition !== c.fact.quote && (
                      <span lang={n.language}>{c.fact.quote} · </span>
                    )}
                    {sourceReference(n, c.fact.page, t)}
                  </span>
                </button>
                <StudentField
                  criterion={c}
                  value={value}
                  change={(v) => {
                    setSuccess(false)
                    entries.set(c.key, v)
                    setDraft(Array.from(entries, ([key, value]) => ({ key, value })))
                  }}
                />
                <div role="status" className={'comparison ' + state}>
                  <b>
                    <Icon />
                    {resultLabel(state, t)}
                  </b>
                  <p>{explanation(c, value, t)}</p>
                </div>
              </fieldset>
            )
          })}
          <p className="subtle">
            {sample
              ? t('Example answers last only in this tab.', 'የምሳሌ መልሶች በዚህ ትር ብቻ ይቆያሉ።')
              : t(
                  'Your answers are optional. They sync only if you choose to sync this notice.',
                  'መልስ መስጠት በፍላጎትዎ ነው። ይህን ሰነድ ለማመሳሰል ከመረጡ ብቻ ከሰነዱ ጋር ይመሳሰላሉ።',
                )}
          </p>
          <div className="buttons mt-3">
            {criteria.some((c) => !c.review) && (
              <Button type="submit" disabled={disabled || !draft}>
                {!saved && !sample
                  ? t('Save notice and answers', 'ሰነዱንና መልሶቹን ያስቀምጡ')
                  : t('Save answers', 'መልሶችን ያስቀምጡ')}
              </Button>
            )}
            {!!n.opportunity?.responses?.length && (
              <Button
                type="button"
                variant="ghost"
                disabled={disabled}
                onClick={() => setConfirm(true)}
              >
                {t('Remove answers', 'መልሶችን ያስወግዱ')}
              </Button>
            )}
          </div>
          {success && (
            <p role="status" className="note">
              {n.opportunity?.responses?.length
                ? t('Answers saved', 'መልሶች ተቀምጠዋል')
                : t('Answers removed', 'መልሶች ተወግደዋል')}
            </p>
          )}
        </form>
      )}
      {!criteria.length && !!n.opportunity?.responses?.length && (
        <Button variant="outline" disabled={disabled} onClick={() => setConfirm(true)}>
          {t('Remove answers', 'መልሶችን ያስወግዱ')}
        </Button>
      )}
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t('Remove your answers?', 'መልሶችዎ ይወገዱ?')}
        description={t(
          'This clears your personal answers for this notice. The original requirements will stay.',
          'የዚህ ማስታወቂያ መልሶችዎ ይሰረዛሉ። ዋናዎቹ መስፈርቶች ይቆያሉ።',
        )}
        close={t('Close', 'ዝጋ')}
      >
        <div className="buttons">
          <Button variant="outline" onClick={() => setConfirm(false)}>
            {t('Cancel', 'ተው')}
          </Button>
          <Button variant="destructive" disabled={disabled} onClick={() => void save(true)}>
            {t('Remove answers', 'መልሶችን ያስወግዱ')}
          </Button>
        </div>
      </Dialog>
    </section>
  )
}
