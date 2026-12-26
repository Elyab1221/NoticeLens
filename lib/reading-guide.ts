import { compact, detect, dateMatches } from './analysis'
import { localDraft } from './bilingual'
import { support } from './evidence'
import { isClosingDate } from './reminders'
import { keyOf, type Notice, type Fact, type Language } from './types'

// Use only complete, recognized sentences. Every point can be opened on its
// original page. Unrecognized language is still available in the source panel.
export function readingGuide(n: Notice, language: Language, disputed: boolean) {
  const points: { fact: Fact; text: string }[] = []
  const seen = new Set<string>()
  for (const kind of ['eligibility', 'document', 'instruction', 'date']) {
    for (const fact of n.facts) {
      if (fact.kind !== kind || support(fact, n) !== 'direct' || seen.has(keyOf(fact))) continue
      if (kind === 'date' && !isClosingDate(fact, n)) continue
      if (disputed && dateMatches(fact.quote).length) continue
      const original = compact(fact.quote)
      const other = localDraft(original)
      if (!other) continue
      const source = detect(original)
      const english = source === 'en' ? original : other
      const amharic = source === 'am' ? original : other
      if (detect(english) !== 'en' || detect(amharic) !== 'am') continue
      const plain = english
        .replace(
          /^(?:Students|Applicants) must have a minimum GPA of ([\d.]+)\.?$/i,
          (_, number: string) => 'Your GPA must be at least ' + number.replace(/\.$/, '') + '.',
        )
        .replace(/^Applicants must be Ethiopian citizens\.?$/i, 'You must be an Ethiopian citizen.')
        .replace(
          /^Applicants must be undergraduate students\.?$/i,
          'You must be an undergraduate student.',
        )
        .replace(
          /^Applicants must be postgraduate students\.?$/i,
          'You must be a postgraduate student.',
        )
        .replace(/^Applicants must be Grade (\d+) students\.?$/i, 'You must be in Grade $1.')
        .replace(/^The application deadline is /i, 'Application deadline · ')
      const text = language === 'am' ? amharic : plain
      points.push({ fact, text })
      seen.add(keyOf(fact))
      break
    }
  }
  return points
}
