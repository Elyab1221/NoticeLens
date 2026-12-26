'use client'
import { dateLocale } from '@/lib/types'
import { useEffect, useRef, useState } from 'react'
import { ExternalLink, Search } from 'lucide-react'
import { publicPage, publicPages, PublicResult, suggestPage } from '@/lib/public-pages'
import { website, WebSource } from '@/lib/research'
import type { Notice } from '@/lib/types'
import type { SaveNotice } from '@/lib/opportunity'
import { useLanguage } from './common'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'

export function PublicSource({
  notice: n,
  online,
  saved,
  save,
  disabled,
  close,
}: {
  notice: Notice
  online: boolean
  saved: boolean
  save: SaveNotice
  disabled: boolean
  close: () => void
}) {
  const { t } = useLanguage()
  const [suggestion] = useState(() => suggestPage(n))
  const [id, choose] = useState<string>(suggestion?.id || '')
  const source = publicPage(id)
  const [result, show] = useState<PublicResult>()
  const [checked, select] = useState<number[]>([])
  const [busy, working] = useState(false)
  const [error, fail] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (result) heading.current?.focus()
  }, [result])
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const sources = n.research || []
  const previous = sources.find((s) => s.url === source?.url)
  const full = !previous && sources.length >= 12

  async function check() {
    if (!source || !online || controller.current) return
    const job = new AbortController()
    controller.current = job
    working(true)
    fail('')
    const timeout = setTimeout(() => job.abort('timeout'), 16000)
    try {
      const response = await fetch('/api/research?page=' + source.id, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        signal: job.signal,
        redirect: 'error',
      })
      if (!response.ok) throw Error()
      const data = PublicResult.parse(await response.json())
      if (data.url !== source.url || !source.title.test(data.title)) throw Error()
      show(data)
    } catch {
      if (!job.signal.aborted || job.signal.reason === 'timeout')
        fail(
          t(
            'No reliable passages could be retrieved. Open the page to check it yourself, or try again. Nothing was saved.',
            'የሚታመን ጽሑፍ አልተገኘም። ገጹን ከፍተው ይመልከቱ ወይም እንደገና ይሞክሩ። ምንም አልተቀመጠም።',
          ),
        )
    } finally {
      clearTimeout(timeout)
      controller.current = null
      working(false)
    }
  }
  async function submit() {
    if (disabled || !result || !checked.length || full || result.url !== source?.url) return
    const parsed = WebSource.safeParse({
      id: previous?.id || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
      url: result.url,
      title: result.title,
      type: 'provider',
      origin: 'provider-page',
      text: result.passages.filter((_, i) => checked.includes(i)).join('\n'),
      published: result.published,
      added: result.retrieved,
    })
    if (parsed.success) {
      const research = previous
        ? sources.map((s) => (s.id === previous.id ? parsed.data : s))
        : [...sources, parsed.data]
      if (await save({ ...n, research }, true)) return close()
    }
    fail(
      t('Could not save the selection. Check your storage.', 'የተመረጠውን ማስቀመጥ አልተቻለም። ማከማቻዎን ያረጋግጡ።'),
    )
  }
  return (
    <Dialog
      open
      onClose={close}
      close={t('Close', 'ዝጋ')}
      title={t('Check a provider page', 'የተቋሙን ገጽ ይመልከቱ')}
      description={t(
        'Choose a programme to check online. Only the page ID goes to NoticeLens. Your file and personal answers stay out of this request.',
        'በበይነመረብ ለማየት መርሐ ግብር ይምረጡ። ወደ NoticeLens የሚላከው የገጹ መለያ ብቻ ነው። ሰነዱና የግል መልሶችዎ አይላኩም።',
      )}
    >
      <div className="public-source">
        <label className="field">
          {t('Provider page', 'የተቋሙ ገጽ')}
          <select
            disabled={busy}
            value={id}
            onChange={(event) => {
              choose(event.target.value)
              show(undefined)
              select([])
              fail('')
            }}
          >
            <option value="">{t('Select a page…', 'ገጽ ይምረጡ…')}</option>
            {publicPages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        {source && (
          <a className="citation" target="_blank" rel="noopener noreferrer" href={source.url}>
            {website(source.url)} <ExternalLink />
          </a>
        )}
        {suggestion && source === suggestion && !result && (
          <p className="subtle">
            {t(
              'Suggested from a name in the notice. Confirm the programme and year.',
              'በማስታወቂያው ላይ ባለ ስም መሠረት ተጠቁሟል። መርሐ ግብሩንና ዓመቱን ያረጋግጡ።',
            )}
          </p>
        )}
        {!source && (
          <p className="subtle">
            {t(
              'No clear match in these pages. For other programmes, use Find public sources and add the relevant announcement.',
              'ከእነዚህ ገጾች ጋር ግልጽ ተዛማጅነት የለም። ሌሎች ይፋዊ ምንጮችን ፈልገው ማስታወቂያውን ያክሉ።',
            )}
          </p>
        )}
        {result && (
          <div>
            <h3 ref={heading} tabIndex={-1}>
              {result.title}
            </h3>
            <p className="subtle" role="status">
              {t('Retrieved ', 'የተገኘበት ቀን ')}
              {new Date(result.retrieved).toLocaleDateString(dateLocale(t))}
              {' · '}
              {result.published
                ? t('Published ', 'የታተመው ') + result.published
                : t('Publication date unknown', 'የሕትመት ቀን አልታወቀም')}
            </p>
            {previous && (
              <details>
                <summary>{t('Previously saved excerpts', 'ቀደም ሲል የተቀመጡ ጥቅሶች')}</summary>
                <blockquote>{previous.text}</blockquote>
              </details>
            )}
            <fieldset className="min-w-0">
              <legend>
                {t(
                  'Select passages that apply to this programme and year. Check the full page for context.',
                  'ለዚህ መርሐ ግብርና ዓመት የሚመለከቱትን ጥቅሶች ይምረጡ። ሙሉ መረጃውን ከዋናው ገጽ ያረጋግጡ።',
                )}
              </legend>
              {result.passages.map((line, i) => (
                <label key={i}>
                  <input
                    type="checkbox"
                    checked={checked.includes(i)}
                    onChange={(e) =>
                      select(e.target.checked ? [...checked, i] : checked.filter((v) => v !== i))
                    }
                  />
                  <span lang="en">{line}</span>
                </label>
              ))}
            </fieldset>
            {previous && (
              <p className="caution">
                {t(
                  'Saving replaces the excerpts for this page. The uploaded notice stays unchanged.',
                  'ሲያስቀምጡ የዚህ ገጽ ቀደምት ጥቅሶች ይተካሉ። የተጫነው ማስታወቂያ አይቀየርም።',
                )}
              </p>
            )}
          </div>
        )}
        {full && (
          <p className="caution">
            {t(
              'Source limit reached. Remove a source to add another.',
              'ሌላ ምንጭ ለማከል አንድ ምንጭ ያስወግዱ።',
            )}
          </p>
        )}
        {!online && !result && (
          <p role="status">{t('Connect to check this page.', 'ይህን ገጽ ለማየት በይነመረብ ያገናኙ።')}</p>
        )}
        {error && (
          <p role="alert" className="caution">
            {error}
          </p>
        )}
        <div className="buttons">
          {result ? (
            <Button onClick={submit} disabled={disabled || full || !checked.length}>
              {previous
                ? t('Replace excerpts', 'ጥቅሶችን ይተኩ')
                : saved
                  ? t('Save excerpts', 'ጥቅሶችን ያስቀምጡ')
                  : t('Save with notice offline', 'ከሰነዱ ጋር ያስቀምጡ')}
            </Button>
          ) : (
            <Button onClick={check} disabled={!source || busy || !online || full}>
              <Search />
              <span aria-live="polite">
                {busy ? t('Checking page…', 'ገጹን በማየት ላይ…') : t('Check page', 'ገጹን ይመልከቱ')}
              </span>
            </Button>
          )}
          <Button variant="outline" onClick={close}>
            {t('Cancel', 'ተው')}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
