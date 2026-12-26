'use client'
import { useState } from 'react'
import { glossary, localDraft, validateTranslation } from '@/lib/bilingual'
import { detect } from '@/lib/analysis'
import type { Notice, Translation } from '@/lib/types'
import type { SaveNotice } from '@/lib/opportunity'
import { useLanguage } from './common'
import { Button } from './ui/button'

export function SectionTranslation({
  notice: n,
  text,
  page,
  save,
  saved,
  busy,
  previous,
}: {
  notice: Notice
  text: string
  page?: number
  save: SaveNotice
  saved: boolean
  busy: boolean
  previous?: Translation
}) {
  const { t } = useLanguage()
  const [draft, edit] = useState<string>()
  const [invalid, fail] = useState(false)
  const am = detect(text) === 'am'
  const target = am ? 'en' : 'am'
  const terms = glossary(text)
  const auto = localDraft(text)
  async function store() {
    let translated: string
    try {
      translated = validateTranslation(text, draft || '')
    } catch {
      fail(true)
      return
    }
    const translations = n.translations.filter((x) => x !== previous)
    if (
      await save(
        {
          ...n,
          translations: [
            ...translations,
            { original: text, translated, target, page, by: 'student' },
          ],
        },
        true,
      )
    )
      edit(undefined)
  }
  return (
    <div className="section-guide">
      {!!terms.length && (
        <details className="mt-3">
          <summary>{t('English–Amharic terms', 'የእንግሊዝኛና የአማርኛ ቃላት')}</summary>
          <dl>
            {terms.map(([en, am]) => (
              <div key={en}>
                <dt lang="en">{en}</dt>
                <dd lang="am">{am}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      {draft === undefined ? (
        <Button
          variant="link"
          disabled={busy}
          onClick={() => {
            edit(previous?.translated || auto)
            fail(false)
          }}
        >
          {previous
            ? t('Edit my translation', 'ትርጉሜን ላርትዕ')
            : auto
              ? t('Review offline translation', 'የመሣሪያውን ትርጉም ይመልከቱ')
              : t('Add my translation', 'የራሴን ትርጉም ልጨምር')}
        </Button>
      ) : (
        <>
          <label className="field">
            {am ? t('English translation', 'የእንግሊዝኛ ትርጉም') : t('Amharic translation', 'የአማርኛ ትርጉም')}
            <textarea
              lang={target}
              rows={6}
              value={draft}
              maxLength={24000}
              onChange={(e) => {
                fail(false)
                edit(e.target.value)
              }}
            />
          </label>
          <p className="subtle">
            {auto && !previous
              ? t(
                  'Draft from common phrases on this device. Check every condition before saving.',
                  'በመሣሪያዎ ከተለመዱ ሐረጎች የተዘጋጀ ረቂቅ ነው። ከማስቀመጥዎ በፊት ሁሉንም መስፈርቶች ያረጋግጡ።',
                )
              : t(
                  'Keep proper names, dates and numbers exactly as written.',
                  'ስሞችን፣ ቀናትንና ቁጥሮችን እንደተጻፉት ያቆዩ።',
                )}
          </p>
          {invalid && (
            <p className="caution" role="alert">
              {t(
                'Check the translation, dates, numbers and institution names.',
                'ትርጉሙን፣ ቀናትን፣ ቁጥሮችንና የተቋማትን ስሞች ያረጋግጡ።',
              )}
            </p>
          )}
          <div className="buttons mt-2">
            <Button disabled={busy || !draft.trim()} onClick={() => void store()}>
              {saved
                ? t('Save translation', 'ትርጉሙን ያስቀምጡ')
                : t('Save with notice offline', 'ከሰነዱ ጋር ያስቀምጡ')}
            </Button>
            <Button variant="ghost" onClick={() => edit(undefined)}>
              {t('Cancel', 'ተው')}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
