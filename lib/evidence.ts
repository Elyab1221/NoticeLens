import { compact } from './analysis'
import type { Fact, Notice, T } from './types'
export type Support = 'direct' | 'partial' | 'unclear' | 'missing'
export function support(f: Fact, n: Notice): Support {
  const page = n.pages[f.page - 1]
  const quote = compact(f.quote)
  if (!page || quote.length < 3 || !compact(page.text).includes(quote)) return 'missing'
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

// Group views of one source, not merely similar wording. Keep original Fact
// identities so date links can still navigate to the stored evidence index.
export function uniquePassages(items: Fact[], n: Notice) {
  const grouped = new Map<string, Fact>()
  for (const f of items) {
    const id = JSON.stringify([f.page, compact(f.quote)])
    const before = grouped.get(id)
    if (!before) {
      grouped.set(id, f)
      continue
    }
    // A date or restriction carries the validation for the whole passage.
    const score = (item: Fact) =>
      item.kind === 'date'
        ? 5
        : item.kind === 'restriction'
          ? 4
          : item.kind === 'unclear'
            ? 0
            : support(item, n) === 'direct'
              ? 3
              : item.kind === 'eligibility'
                ? 2
                : 1
    if (score(f) > score(before)) grouped.set(id, f)
  }
  return [...grouped.values()]
}
