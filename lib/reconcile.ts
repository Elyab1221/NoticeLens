import { deadlineReference, localFindings, splitSentences } from './analysis'
import { reconcileDates } from './calendar-dates'
import { sectionKind, textContinuation } from './layout'
import { compact, locate, passageId, findingId } from './passage'
import { keyOf, type Fact, type Notice } from './types'

// Earlier records can have partial quotes, two analyses of one passage,
// or a missing condition. Re-read their stored text only. No file access,
// network request, provider change or database write happens on open.
export function reconcileSaved(saved: Notice): Notice {
  const n = reconcileDates(saved)
  const { pages } = n
  const lines = pages.map((p) => splitSentences(p.text, p.ocr || !p.positions?.length, p.positions))
  const local = localFindings(pages, lines)
  const conditions = local.facts.filter((f) =>
    ['eligibility', 'requirement', 'purpose', 'audience', 'document', 'instruction'].includes(
      f.kind,
    ),
  )
  const ids = new Set<string>()
  const facts: Fact[] = []
  const remap = new Map<string, string>()
  const add = (f: Fact, recovered = false) => {
    const key = findingId(f, pages)
    if (ids.has(key)) return
    ids.add(key)
    if (recovered && f.kind === 'document') {
      // An older packet can contain 1, 2 and 4. Insert the recovered
      // evidence at its original page location, ahead of item 4.
      const start = locate(pages[f.page - 1], f.quote)?.start
      const next = facts.findIndex(
        (other) =>
          other.kind === 'document' &&
          (other.page > f.page ||
            (other.page === f.page &&
              start !== undefined &&
              (locate(pages[f.page - 1], other.quote)?.start ?? -1) > start)),
      )
      if (next >= 0) {
        facts.splice(next, 0, f)
        return
      }
    }
    facts.push(f)
  }
  const instructions = new Set(
    local.facts
      .filter((f) => f.kind === 'instruction' || f.kind === 'document')
      .map((f) => passageId(f, pages)),
  )
  const progress = new Set([...n.checked, ...(n.opportunity?.notes ?? []).map((note) => note.id)])
  const eligibility = new Set(conditions.filter((f) => f.kind === 'eligibility').map(keyOf))
  for (const f of n.facts) {
    if (sectionKind(compact(f.quote))) continue
    if (f.kind === 'requirement' && eligibility.has(keyOf(f)) && !progress.has(keyOf(f))) continue
    if (f.kind === 'unclear' && deadlineReference(f.quote) && instructions.has(passageId(f, pages)))
      continue
    if (['eligibility', 'requirement', 'instruction', 'document'].includes(f.kind)) {
      const page = pages[f.page - 1]
      const old = locate(page, f.quote)
      const quote = compact(f.quote)
      const full =
        old &&
        conditions.find((c) => {
          if (c.page !== f.page || c.kind !== f.kind || c.quote.length <= quote.length) return false
          if (c.quote.startsWith(quote + ' ') && locate(page, c.quote)?.start === old.start)
            return true
          if (!c.quote.endsWith(quote)) return false
          const left = c.quote.slice(0, -quote.length).trim()
          const span = locate(page, c.quote)
          return span?.end === old.end && textContinuation(left, quote)
        })
      if (full) {
        remap.set(keyOf(f), keyOf(full))
        add({
          ...f,
          ...full,
          uncertain: f.uncertain || full.uncertain,
          optional: f.optional || full.optional,
        })
        continue
      }
    }
    add(f)
  }
  const warnings = [...(n.warnings || [])]
  for (const f of conditions) {
    if (facts.length >= 300) {
      if (!warnings.includes('limit')) warnings.push('limit')
      break
    }
    add(f, true)
  }
  for (const warning of ['limit', 'eligibility-review']) {
    if (local.warnings.includes(warning) && !warnings.includes(warning)) warnings.push(warning)
  }
  if (
    facts.length === n.facts.length &&
    facts.every((f, i) => n.facts[i] === f) &&
    warnings.length === (n.warnings?.length ?? 0)
  )
    return n
  return {
    ...n,
    facts,
    warnings,
    ...(remap.size && n.opportunity?.notes
      ? {
          opportunity: {
            ...n.opportunity,
            notes: n.opportunity.notes.map((note) => ({
              ...note,
              id: remap.get(note.id) ?? note.id,
            })),
          },
        }
      : {}),
    checked: remap.size ? [...new Set(n.checked.map((id) => remap.get(id) ?? id))] : n.checked,
  }
}
