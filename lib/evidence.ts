import { compact, locate, passageId, sourcePosition } from './passage'
import type { Fact, Notice, T } from './types'
export type Support = 'direct' | 'partial' | 'unclear' | 'missing'
export function support(f: Fact, n: Notice): Support {
  const page = n.pages[f.page - 1]
  const quote = compact(f.quote)
  if (!locate(page, quote)) return 'missing'
  if (f.uncertain || f.kind === 'unclear') return 'unclear'
  if (page.ocr || !f.value || !quote.includes(compact(f.value))) return 'partial'
  return 'direct'
}
export function supportLabel(status: Support, t: T) {
  return {
    direct: t('Directly supported', 'በቀጥታ ተረጋግጧል'),
    partial: t('Partially supported', 'በከፊል ተረጋግጧል'),
    unclear: t('Unclear', 'ግልጽ አይደለም'),
    missing: t('Not found', 'አልተገኘም'),
  }[status]
}
export function sourceStatus(f: Fact, n: Notice, t: T) {
  const level = support(f, n)
  return (
    supportLabel(level, t) +
    (level !== 'missing' && n.pages[f.page - 1]?.ocr
      ? ' · ' + t('OCR · check original', 'ከምስል የተነበበ · ያረጋግጡ')
      : '')
  )
}

// Keep one evidence record per original passage. Its associated findings
// remain available to the checklist, date parser and eligibility questions.
export function evidenceFor(items: Fact[], n: Notice) {
  const bySource = new Map<string, Fact[]>()
  for (const fact of items) {
    const id = passageId(fact, n.pages)
    const matches = bySource.get(id)
    if (matches) matches.push(fact)
    else bySource.set(id, [fact])
  }
  const score = (f: Fact) => {
    if (f.kind === 'unclear') return 0
    const direct = support(f, n) === 'direct'
    return (
      (direct ? 10 : 0) +
      (f.kind === 'date'
        ? 5
        : f.kind === 'restriction'
          ? 4
          : f.kind === 'eligibility'
            ? 3
            : f.kind === 'term'
              ? 1
              : 2)
    )
  }
  return Array.from(bySource, ([id, findings]) => {
    const fact = findings.reduce((best, f) => (score(f) > score(best) ? f : best))
    return {
      id,
      fact,
      findings,
      source: sourcePosition(fact, n.pages),
      classification: support(fact, n),
    }
  })
}

export function uniquePassages(items: Fact[], n: Notice) {
  return evidenceFor(items, n).map((record) => record.fact)
}
