'use client'
import { useEffect, useRef, useState } from 'react'
import { FileInput } from 'lucide-react'
import { WebSource, website } from '@/lib/research'
import type { Notice } from '@/lib/types'
import type { SaveNotice } from '@/lib/opportunity'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { useLanguage } from './common'
import { extract } from '@/lib/extract'

export function SourceEditor({
  notice: n,
  initial,
  close,
  save,
  saved,
  disabled,
}: {
  notice: Notice
  initial?: WebSource
  close: () => void
  save: SaveNotice
  saved: boolean
  disabled: boolean
}) {
  const { t } = useLanguage()
  const [url, link] = useState(initial?.url || '')
  const [title, name] = useState(initial?.title || '')
  const [text, excerpt] = useState(initial?.text || '')
  const [published, date] = useState(initial?.published || '')
  const [type, classify] = useState<WebSource['type']>(initial?.type || 'unsure')
  const [origin, setOrigin] = useState<WebSource['origin']>(initial?.origin || 'excerpt')
  const [status, progress] = useState('')
  const [error, fail] = useState('')
  const control = useRef<AbortController | null>(null)
  const [issue, note] = useState('')
  const [deleting, remove] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => () => control.current?.abort(), [])
  async function read(input: File) {
    if (control.current) return
    const job = new AbortController()
    control.current = job
    fail('')
    note('')
    progress(t('Reading on this device…', 'በመሣሪያዎ ላይ በማንበብ ላይ…'))
    try {
      let content = ''
      if (/\.html?$/i.test(input.name)) {
        if (input.size > 2000000) throw Error()
        const { readWebpage } = await import('@/lib/read-webpage')
        const page = readWebpage(await input.text())
        content = page.text
        link(page.url)
        name(page.title)
        date(page.published)
        setOrigin('page')
      } else {
        const pages = await extract(
          input,
          (_, current, total) => progress(t('Reading page ', 'ገጽ ') + current + ' / ' + total),
          job.signal,
        )
        content = pages.map((p) => p.text).join('\n')
        link('')
        name(pages[0]?.heading || '')
        date('')
        setOrigin('document')
      }
      if (!job.signal.aborted) {
        classify('unsure')
        excerpt(content.slice(0, 12000))
        note(
          content.length > 12000
            ? t(
                'Only the first 12,000 characters were imported. Replace with a shorter relevant excerpt if needed.',
                'የመጀመሪያዎቹ 12,000 ቁምፊዎች ብቻ ተነብበዋል። አስፈላጊውን ክፍል ያስገቡ።',
              )
            : t(
                'Review the imported text and link before saving. Nothing has been verified online.',
                'ከማስቀመጥዎ በፊት ጽሑፉንና ማገናኛውን ያረጋግጡ። በበይነመረብ አልተረጋገጠም።',
              ),
        )
      }
    } catch {
      if (!job.signal.aborted)
        fail(
          t(
            'Could not read this source. Try a saved HTML page up to 2 MB, a readable PDF or photo up to 12 MB, or paste an excerpt.',
            'ምንጩ አልተነበበም። እስከ 2 ሜጋባይት የሆነ HTML፣ እስከ 12 ሜጋባይት የሆነ PDF ወይም ፎቶ ይምረጡ ወይም ጽሑፉን ይለጥፉ።',
          ),
        )
    } finally {
      control.current = null
      progress('')
    }
  }
  async function submit() {
    fail('')
    const sources = [...(n.research || [])]
    const index = sources.findIndex((s) => s.id === initial?.id)
    if (deleting && index !== -1) sources.splice(index, 1)
    else {
      if (!website(url)) {
        fail(t('Enter the HTTPS address of the public source.', 'የምንጩን HTTPS አድራሻ ያስገቡ።'))
        return
      }
      if (sources.some((s) => s.id !== initial?.id && s.url === url.trim())) {
        fail(
          t(
            'This page is already listed. Edit its source instead.',
            'ይህ ገጽ አስቀድሞ ተመዝግቧል። ምንጩን ያርትዑ።',
          ),
        )
        return
      }
      const unchanged =
        initial &&
        initial.title === title &&
        initial.url === url &&
        initial.text === text &&
        initial.published === published &&
        initial.type === type
      const parsed = WebSource.safeParse({
        id: initial?.id || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
        url,
        title,
        origin: origin === 'provider-page' && !unchanged ? 'excerpt' : origin,
        type,
        text,
        published,
        added: unchanged ? initial.added : Date.now(),
      })
      if (!parsed.success) {
        fail(
          t(
            'Check the title, publication date and excerpt (10–12,000 characters).',
            'ርዕስ፣ የሕትመት ቀንና የጽሑፍ ርዝመት (10–12,000 ቁምፊዎች) ያረጋግጡ።',
          ),
        )
        return
      }
      if (index === -1) sources.push(parsed.data)
      else sources[index] = parsed.data
    }
    if (await save({ ...n, research: sources }, true)) close()
    else fail(t('Unable to save. Check device storage.', 'ማስቀመጥ አልተቻለም። የመሣሪያውን ማከማቻ ያረጋግጡ።'))
  }
  return (
    <Dialog
      open
      onClose={close}
      close={t('Close', 'ዝጋ')}
      title={
        deleting
          ? t('Remove source?', 'ምንጩ ይወገድ?')
          : initial
            ? t('Review source', 'ምንጭ ይመልከቱ')
            : t('Add a public source', 'የሕዝብ ምንጭ ያክሉ')
      }
      description={
        deleting
          ? t(
              'This removes its excerpts and web dates. The uploaded notice is unchanged.',
              'ጥቅሶቹና ቀናቱ ይወገዳሉ። የተጫነው ማስታወቂያ አይቀየርም።',
            )
          : t(
              'Use the provider’s own announcement. Paste only public passages you need, or import a saved page, PDF or image.',
              'የሰጪውን ይፋዊ ማስታወቂያ ይጠቀሙ። አስፈላጊውን ጽሑፍ ይለጥፉ፣ ወይም የተቀመጠ ገጽ፣ PDF ወይም ምስል ይምረጡ።',
            )
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        {!deleting && (
          <>
            {!initial && (
              <>
                <input
                  hidden
                  type="file"
                  aria-label={t('Source file', 'የምንጭ ፋይል')}
                  ref={file}
                  accept=".html,.htm,.pdf,.png,.jpg,.jpeg"
                  onChange={(e) => {
                    const input = e.target.files?.[0]
                    if (input) void read(input)
                    e.target.value = ''
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!!status}
                  onClick={() => file.current?.click()}
                >
                  <FileInput />
                  {t('Import a saved page or file', 'ገጽ ወይም ፋይል ይጫኑ')}
                </Button>
                {(status || issue) && (
                  <p className="subtle" role="status">
                    {status || issue}
                  </p>
                )}
              </>
            )}
            <fieldset disabled={!!status} className="min-w-0">
              <label className="field">
                {t('Source URL', 'የምንጩ አድራሻ')}
                <input
                  type="url"
                  required
                  maxLength={2048}
                  value={url}
                  placeholder="https://"
                  onChange={(e) => {
                    link(e.target.value)
                    classify('unsure')
                    setOrigin('excerpt')
                  }}
                />
              </label>
              <label className="field">
                {t('Page title', 'የገጽ ርዕስ')}
                <input
                  required
                  maxLength={220}
                  value={title}
                  onChange={(e) => name(e.target.value)}
                />
              </label>
              <label className="field">
                {t('Source type (your assessment)', 'የምንጭ ዓይነት (በእርስዎ ግምገማ)')}
                <select
                  value={type}
                  onChange={(e) => classify(e.target.value as WebSource['type'])}
                >
                  <option value="unsure">{t('Unverified', 'ያልተረጋገጠ')}</option>
                  <option value="provider">{t('Official provider', 'ይፋዊ ሰጪ')}</option>
                  <option value="third-party">{t('Third party', 'ሌላ ወገን')}</option>
                </select>
              </label>
              <label className="field">
                {t('Publication date (Gregorian, if stated)', 'የሕትመት ቀን (እ.ኤ.አ.፣ ከተገለጸ)')}
                <input
                  type="date"
                  min="1900-01-01"
                  max="2300-12-31"
                  value={published}
                  onChange={(e) => date(e.target.value)}
                />
              </label>
              <label className="field">
                {t('Original excerpt', 'የምንጩ ጽሑፍ')}
                <textarea
                  required
                  minLength={10}
                  maxLength={12000}
                  rows={5}
                  value={text}
                  onChange={(e) => {
                    excerpt(e.target.value)
                    setOrigin('excerpt')
                  }}
                />
              </label>
            </fieldset>
          </>
        )}
        {error && (
          <p role="alert" className="caution">
            {error}
          </p>
        )}
        <div className="buttons mt-4">
          <Button
            type="submit"
            variant={deleting ? 'destructive' : 'default'}
            disabled={!!status || disabled}
          >
            {deleting
              ? t('Remove source', 'ምንጩን አስወግድ')
              : saved
                ? t('Save source', 'ምንጩን ያስቀምጡ')
                : t('Save with notice offline', 'ከሰነዱ ጋር ያስቀምጡ')}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => (deleting ? remove(false) : close())}
          >
            {t('Cancel', 'ተው')}
          </Button>
          {initial && !deleting && (
            <Button type="button" variant="ghost" onClick={() => remove(true)}>
              {t('Remove source', 'ምንጩን አስወግድ')}
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  )
}
