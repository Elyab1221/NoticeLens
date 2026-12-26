import { deadlineReference, localFindings, splitSentences } from './analysis'
import { reconcileDates } from './calendar-dates'
import { textContinuation } from './layout'
import { compact, locate, passageId, findingId } from './passage'
import { keyOf, type Fact, type Notice } from './types'

// Earlier records can have partial quotes, two analyses of one passage,
// or a missing condition. Re-read their stored text only. No file access,
// network request, provider change or database write happens on open.
export function reconcileSaved(saved: Notice): Notice {
  const n = reconcileDates(saved)
  const { pages } = n
  const lines = pages.map((p) => splitSentences(p.text, p.ocr || !p.positions?.length))
  const local = localFindings(pages, lines)
  const conditions = local.facts.filter(
    (f) => f.kind === 'eligibility' || f.kind === 'requirement' || f.kind === 'purpose',
  )
  const ids = new Set<string>()
  const facts: Fact[] = []
  const remap = new Map<string, string>()
  const add = (f: Fact) => {
    const key = findingId(f, pages)
    if (ids.has(key)) return
    ids.add(key)
    facts.push(f)
  }
  const instructions = new Set(
    local.facts
      .filter((f) => f.kind === 'instruction' || f.kind === 'document')
      .map((f) => passageId(f, pages)),
  )
  for (const f of n.facts) {
    if (f.kind === 'unclear' && deadlineReference(f.quote) && instructions.has(passageId(f, pages)))
      continue
    if (f.kind === 'eligibility' || f.kind === 'requirement') {
      const page = pages[f.page - 1]
      const old = locate(page, f.quote)
      const quote = compact(f.quote)
      const full =
        old &&
        conditions.find((c) => {
          if (
            c.page !== f.page ||
            c.kind !== f.kind ||
            c.quote.length <= quote.length ||
            !c.quote.endsWith(quote)
          )
            return false
          const left = c.quote.slice(0, -quote.length).trim()
          const span = locate(page, c.quote)
          return span?.end === old.end && textContinuation(left, quote)
        })
      if (full) {
        remap.set(keyOf(f), keyOf(full))
        add(full)
        continue
      }
    }
    add(f)
  }
  const warnings = [...(n.warnings || [])]
  for (const f of [
    ...conditions,
    ...local.facts.filter((f) => f.kind === 'instruction' && deadlineReference(f.quote)),
  ]) {
    if (facts.length >= 300) {
      if (!warnings.includes('limit')) warnings.push('limit')
      break
    }
    add(f)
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
    checked: remap.size ? [...new Set(n.checked.map((id) => remap.get(id) ?? id))] : n.checked,
  }
}
