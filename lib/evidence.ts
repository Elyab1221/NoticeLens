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
