'use client'
import { useState } from 'react'
import { compact } from '@/lib/analysis'
import type { Fact, Notice } from '@/lib/types'
import { useLanguage } from './common'
import { FactLine } from './insights'
import { Button } from './ui/button'

function passages(notice: Notice, query: string) {
  const term = compact(query).toLowerCase()
  const results: Fact[] = []
  if (!term) return results
  for (const [index, page] of notice.pages.entries()) {
    const text = compact(page.text)
    const lower = text.toLowerCase()
    let at = lower.indexOf(term)
    while (at >= 0) {
      const start = Math.max(0, at - 74)
      const end = Math.min(text.length, at + term.length + 105)
      const quote = text.slice(start, end).trim()
      results.push({ page: index + 1, kind: 'purpose', value: quote, quote })
      if (results.length === 12) return results
      at = lower.indexOf(term, end)
    }
  }
  return results
}

export function PassageSearch({ notice, select }: { notice: Notice; select: (f: Fact) => void }) {
  const { t } = useLanguage()
  const [input, edit] = useState('')
  const [matches, show] = useState<Fact[]>()
  return (
    <details className="ask">
      <summary>{t('Find text in this notice', 'በሰነዱ ውስጥ ጽሑፍ ይፈልጉ')}</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          show(passages(notice, input))
        }}
      >
        <label className="field">
          {t('Word or phrase', 'ቃል ወይም ሐረግ')}
          <input
            type="search"
            autoComplete="off"
            value={input}
            maxLength={100}
            onChange={(e) => {
              edit(e.target.value)
              show(undefined)
            }}
          />
        </label>
        <Button variant="outline" disabled={!input.trim()} type="submit">
          {t('Find passages', 'ጥቅሶችን ይፈልጉ')}
        </Button>
      </form>
      <p className="subtle" role="status">
        {matches?.length === 0
          ? t(
              'No matching passage. Try a shorter phrase or check the original.',
              'ተዛማጅ ጽሑፍ አልተገኘም። በአጭር ሐረግ ይሞክሩ ወይም ዋናውን ሰነድ ይመልከቱ።',
            )
          : matches
            ? t('Matching passages, up to 12', 'ተዛማጅ ጥቅሶች፣ እስከ 12') + ' · ' + matches.length
            : t('Search the extracted text on this device.', 'በመሣሪያዎ ላይ በተነበበው ጽሑፍ ውስጥ ይፈልጉ።')}
      </p>
      {matches?.map((fact, i) => (
        <FactLine key={i} {...{ fact, notice, select }} />
      ))}
    </details>
  )
}
