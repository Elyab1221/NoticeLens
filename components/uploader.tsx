'use client'
import { useEffect, useRef, useState } from 'react'
import { Upload, ArrowRight, ShieldCheck, FileText, BookOpen } from 'lucide-react'
import { ErrorState, ProcessingState, useLanguage } from './common'
import { Button } from './ui/button'
import { fingerprint } from '@/lib/fingerprint'
import { analyzeLocal } from '@/lib/analysis'
import {
  MAX_TEXT,
  extract,
  imagePreview,
  renderPDF,
  validateFile,
  type ScanLanguage,
  type ScanStage,
} from '@/lib/extract'
import { readableBytes } from '@/lib/database'
import type { Notice, T } from '@/lib/types'
// The app owns the file and the worker. Views can unmount without interrupting either.
export function useDocumentUpload(t: T, onComplete: (n: Notice) => void) {
  const [scanLanguage, setScanLanguage] = useState<ScanLanguage>('both')
  const controller = useRef<AbortController | null>(null)
  const [file, setFile] = useState<File>()
  const [hash, setHash] = useState('')
  const [progress, report] = useState<{
    stage: 'checking' | 'starting' | ScanStage
    page?: number
    total?: number
    percent?: number
  }>()
  const labels = {
    checking: t('Checking the file…', 'ፋይሉን በማረጋገጥ ላይ…'),
    starting: t('Reading your document…', 'ሰነዱን በማንበብ ላይ…'),
    engine: t('Starting the scan reader…', 'የምስል አንባቢውን በማስጀመር ላይ…'),
    languages: t('Loading recognition languages…', 'የቋንቋ ፋይሎችን በመጫን ላይ…'),
    ocr: t('Reading scan', 'ምስሉን በማንበብ ላይ'),
    text: t('Reading text', 'ጽሑፍ በማንበብ ላይ'),
  }
  const status = progress
    ? labels[progress.stage] +
      (progress.total && progress.total > 1 ? ' · ' + progress.page + ' / ' + progress.total : '') +
      (progress.percent === undefined ? '' : ' · ' + progress.percent + '%')
    : ''
  const [errorKey, setError] = useState('')
  const [pasted, setPasted] = useState('')
  const [textMode, showText] = useState(false)
  const [preview, setPreview] = useState('')
  const [pdfCount, setPdfCount] = useState(0)
  const seq = useRef(0)
  useEffect(
    () => () => {
      seq.current++
      controller.current?.abort()
    },
    [],
  )
  const errors: Record<string, string> = {
    multiple: t('Choose one file at a time.', 'አንድ ፋይል ብቻ ይምረጡ።'),
    emptyPaste: t('Paste the notice before analyzing it.', 'ከመተንተንዎ በፊት የማስታወቂያውን ጽሑፍ ይለጥፉ።'),
    shortPaste: t(
      'Paste a readable notice with at least five letters.',
      'ቢያንስ አምስት ፊደላት ያሉትን ጽሑፍ ይለጥፉ።',
    ),
    pasteFailed: t(
      'Could not analyze this text. Try a shorter passage.',
      'ይህን ጽሑፍ መተንተን አልተቻለም። አጭር ጽሑፍ ይሞክሩ።',
    ),
    empty: t('This file is empty. Choose another copy.', 'ፋይሉ ባዶ ነው። ሌላ ቅጂ ይምረጡ።'),
    size: t(
      'Choose a file under 12 MB. Try saving only the pages you need.',
      'እስከ 12 ሜባ የሆነ ፋይል ይምረጡ።',
    ),
    format: t(
      'Choose a valid PDF, JPG, JPEG or PNG. Check that the extension matches the file.',
      'ትክክለኛ PDF፣ JPG፣ JPEG ወይም PNG ይምረጡ።',
    ),
    pixels: t('Resize the image to 24 megapixels or less.', 'ምስሉን ወደ 24 ሜጋፒክስል ወይም ከዚያ በታች ያሳንሱ።'),
    pages: t('Choose a PDF with at most 20 pages.', 'እስከ 20 ገጽ ያለውን PDF ይምረጡ።'),
    scans: t('Choose up to 8 scanned pages at a time.', 'እስከ 8 የተቃኙ ገጾች ይምረጡ።'),
    length: t(
      'The text is too long. Choose a shorter section.',
      'ጽሑፉ በጣም ረጅም ነው። አጠር ያለ ክፍል ይምረጡ።',
    ),
    unreadable: t(
      'No readable text found. Try a clearer, upright image in good light.',
      'ግልጽ ጽሑፍ አልተገኘም። ብርሃን ባለበት እንደገና ፎቶ ያንሱ።',
    ),
    engine: t(
      'The scan reader could not start. Reconnect to load its language files.',
      'የምስል አንባቢው አልጀመረም። በይነመረብ ያገናኙ።',
    ),
    timeout: t(
      'Reading took too long. Try fewer pages or a smaller image.',
      'ጊዜው አልቋል። ያነሱ ገጾች ይሞክሩ።',
    ),
  }
  const error = errorKey
    ? errors[errorKey] ||
      t(
        'This file could not be opened. Try an unlocked, undamaged copy or a clear photo.',
        'ፋይሉ አልተከፈተም። ሌላ ቅጂ ወይም ግልጽ ፎቶ ይሞክሩ።',
      )
    : ''
  function fail(e: unknown) {
    const code = e instanceof Error ? e.message : ''
    setError(Object.hasOwn(errors, code) ? code : 'fileError')
  }
  function enterText(value: string) {
    setPasted(value)
    setError('')
  }
  async function readText() {
    if (progress) return
    if (!pasted.trim()) return setError('emptyPaste')
    if (pasted.length > MAX_TEXT) return setError('length')
    if (!/(?:\p{L}[^\p{L}]*){5}/u.test(pasted)) return setError('shortPaste')
    const token = ++seq.current
    report({ stage: 'starting' })
    setError('')
    // Yield a frame for feedback and let the existing cancellation token win.
    await new Promise((resolve) => setTimeout(resolve, 30))
    if (seq.current !== token) return
    try {
      const result = analyzeLocal([{ text: pasted, ocr: false }])
      reset()
      enterText('')
      showText(false)
      onComplete(result)
    } catch {
      report(undefined)
      setError('pasteFailed')
    }
  }
  function reset() {
    seq.current++
    controller.current?.abort()
    controller.current = null
    report(undefined)
    setFile(undefined)
    setHash('')
    setScanLanguage('both')
    setPreview('')
    setError('')
    setPdfCount(0)
  }
  async function choose(files: FileList | null) {
    if (!files?.length) return
    reset()
    if (files.length !== 1) {
      setError('multiple')
      return
    }
    const f = files[0],
      token = seq.current
    try {
      report({ stage: 'checking' })
      const kind = await validateFile(f)
      if (token !== seq.current) return
      const digest = await fingerprint(f)
      if (token !== seq.current) return
      setHash(digest)
      if (kind === 'pdf') {
        const canvas = document.createElement('canvas')
        const count = await renderPDF(f, 1, canvas)
        if (token !== seq.current) return
        setPdfCount(count)
        setPreview(canvas.toDataURL('image/jpeg', 0.7))
      } else {
        const data = await imagePreview(f)
        if (token !== seq.current) return
        setPreview(data)
      }
      setFile(f)
    } catch (e) {
      if (token === seq.current) fail(e)
    } finally {
      if (token === seq.current) report(undefined)
    }
  }
  async function read() {
    if (!file || controller.current) return
    const abort = new AbortController()
    controller.current = abort
    const token = seq.current
    setError('')
    report({ stage: 'starting' })
    const timer = setTimeout(() => {
      if (seq.current === token) {
        seq.current++
        abort.abort()
        controller.current = null
        report(undefined)
        fail(Error('timeout'))
      }
    }, 150000)
    try {
      const pages = await extract(
        file,
        (stage, page, total, percent) => {
          if (token === seq.current) report({ stage, page, total, percent })
        },
        abort.signal,
        scanLanguage,
      )
      if (token === seq.current) {
        const notice = { ...analyzeLocal(pages, file), fingerprint: hash }
        reset()
        onComplete(notice)
      }
    } catch (e) {
      if (token === seq.current) fail(e)
    } finally {
      clearTimeout(timer)
      if (token === seq.current) {
        controller.current = null
        report(undefined)
      }
    }
  }
  return {
    hash,
    pasted,
    enterText,
    readText,
    textMode,
    showText: (enabled: boolean) => {
      setError('')
      showText(enabled)
    },
    file,
    preview,
    status,
    error,
    pdfCount,
    scanLanguage,
    setScanLanguage,
    choose,
    read,
    reset,
  }
}

export type Upload = ReturnType<typeof useDocumentUpload>

export function DocumentUploader({ upload }: { upload: Upload }) {
  const { t } = useLanguage()
  const input = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const {
    file,
    preview,
    status,
    error,
    pdfCount,
    scanLanguage,
    setScanLanguage,
    choose,
    read,
    reset,
  } = upload
  useEffect(() => {
    if (file || status || upload.textMode) return
    function paste(event: ClipboardEvent) {
      if (
        event.defaultPrevented ||
        document.querySelector('[role="dialog"]') ||
        (event.target instanceof Element &&
          event.target.closest('input, textarea, [contenteditable]'))
      )
        return
      const files = event.clipboardData?.files
      if (!files?.length || !files[0].type.startsWith('image/')) return
      event.preventDefault()
      void choose(files)
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, [file, status, choose, upload.textMode])
  return (
    <div>
      {!status && !file && (
        <div
          className="switch input-mode"
          role="group"
          aria-label={t('Notice input', 'የማስታወቂያ ግብዓት')}
        >
          <button
            type="button"
            aria-pressed={!upload.textMode}
            onClick={() => upload.showText(false)}
          >
            <Upload />
            {t('Upload document', 'ሰነድ ይጫኑ')}
          </button>
          <button
            type="button"
            aria-pressed={upload.textMode}
            onClick={() => upload.showText(true)}
          >
            <FileText />
            {t('Paste notice text', 'ጽሑፍ ይለጥፉ')}
            {!upload.textMode && upload.pasted.trim() ? ' •' : ''}
          </button>
        </div>
      )}
      <input
        ref={input}
        hidden
        type="file"
        accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
        aria-label={t('Choose a document', 'ሰነድ ይምረጡ')}
        onChange={(e) => {
          void choose(e.target.files)
          e.target.value = ''
        }}
      />
      {status ? (
        <div>
          <ProcessingState>{status}</ProcessingState>
          <p className="subtle scan-hint">
            {t(
              'You can switch sections while this runs. Keep this tab open.',
              'በማንበብ ላይ እያለ ወደ ሌላ ክፍል መቀየር ይችላሉ። ይህን ትር ክፍት ያድርጉ።',
            )}
          </p>
          <Button variant="outline" onClick={reset}>
            {t('Cancel', 'ተው')}
          </Button>
        </div>
      ) : file ? (
        <div className="upload-review">
          {preview ? (
            <img src={preview} alt={t('First page preview', 'የመጀመሪያ ገጽ ቅድመ ዕይታ')} />
          ) : (
            <FileText />
          )}
          <div className="file-label">
            <h3>{file.name}</h3>
            <p className="subtle">
              {readableBytes(file.size, t)}{' '}
              {pdfCount ? ' · ' + pdfCount + ' ' + t('page(s)', 'ገጽ') : ''}
            </p>
            {!pdfCount && (
              <label className="field scan-language">
                {t('Text in the image', 'በምስሉ ውስጥ ያለው ጽሑፍ')}
                <select
                  value={scanLanguage}
                  onChange={(e) => setScanLanguage(e.target.value as ScanLanguage)}
                >
                  <option value="both">{t('English and Amharic', 'እንግሊዝኛ እና አማርኛ')}</option>
                  <option value="eng">{t('English only', 'እንግሊዝኛ ብቻ')}</option>
                  <option value="amh">{t('Amharic only', 'አማርኛ ብቻ')}</option>
                </select>
                <small>
                  {t(
                    'For a faster scan, choose one language if the image uses only that language.',
                    'ምስሉ አንድ ቋንቋ ብቻ ከያዘ ፈጥኖ ለማንበብ ያንን ቋንቋ ይምረጡ።',
                  )}
                </small>
              </label>
            )}
            <div className="buttons">
              <Button onClick={read}>
                {t('Read document', 'ሰነዱን ያንብቡ')}
                <ArrowRight />
              </Button>
              <Button onClick={reset} variant="outline">
                {t('Remove', 'አስወግድ')}
              </Button>
            </div>
          </div>
        </div>
      ) : upload.textMode ? (
        <form
          className="paste-notice"
          onSubmit={(event) => {
            event.preventDefault()
            void upload.readText()
          }}
        >
          <label className="field">
            {t('Notice text', 'የማስታወቂያው ጽሑፍ')}
            <textarea
              rows={8}
              placeholder={t(
                'Paste the full notice, including requirements and dates…',
                'ሙሉውን ማስታወቂያ ከመስፈርቶችና ቀኖች ጋር ይለጥፉ…',
              )}
              value={upload.pasted}
              spellCheck={false}
              autoComplete="off"
              aria-invalid={!!error}
              aria-describedby="text-count"
              onChange={(e) => upload.enterText(e.target.value)}
            />
          </label>
          <p id="text-count" className="subtle">
            {upload.pasted.length.toLocaleString('en')} / {MAX_TEXT.toLocaleString('en')}{' '}
            {t('characters', 'ቁምፊዎች')}
          </p>
          <div className="buttons">
            <Button type="submit">
              {t('Analyze text', 'ጽሑፉን ይተንትኑ')}
              <ArrowRight />
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={!upload.pasted}
              onClick={() => upload.enterText('')}
            >
              {t('Clear text', 'ጽሑፉን ያጽዱ')}
            </Button>
          </div>
        </form>
      ) : (
        <div
          className={'drop ' + (drag ? 'over' : '')}
          onDragOver={(e) => {
            e.preventDefault()
            setDrag(true)
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            void choose(e.dataTransfer.files)
          }}
        >
          <Upload />
          <h2>
            {drag
              ? t('Drop your file here', 'ፋይሉን እዚህ ያስቀምጡ')
              : t('Drop a notice or paste a screenshot', 'ማስታወቂያ ያስቀምጡ ወይም የማያ ገጽ ምስል ይለጥፉ')}
          </h2>
          <p>
            {t(
              'PDF, JPG, JPEG or PNG · Up to 12 MB · 20 pages or 8 scans',
              'PDF፣ JPG፣ JPEG ወይም PNG · 12 ሜባ · 20 ገጾች ወይም 8 ምስሎች',
            )}
          </p>
          <Button onClick={() => input.current?.click()}>{t('Choose a file', 'ፋይል ይምረጡ')}</Button>
        </div>
      )}
      {!!error && <ErrorState>{error}</ErrorState>}
      <div className="upload-options">
        <p className="note">
          <ShieldCheck />
          {t(
            'Your device reads the notice. You choose what to save and sync.',
            'ማስታወቂያው በመሣሪያዎ ይነበባል። የሚያስቀምጡትንና የሚያመሳስሉትን እርስዎ ይመርጣሉ።',
          )}
        </p>
      </div>
    </div>
  )
}
export function NewAnalysis({ children }: { children: React.ReactNode }) {
  const { t } = useLanguage()
  return (
    <div className="container-page">
      <header className="page-title">
        <h1>{t('Analyze a document', 'ሰነድ ይተንትኑ')}</h1>
        <p>
          {t(
            'Check eligibility, deadlines and required documents with links to the source. Build your application roadmap and choose whether to research the opportunity online.',
            'ብቁነትን፣ ቀነ ገደቦችንና አስፈላጊ ሰነዶችን ከምንጩ ጋር ያረጋግጡ። የማመልከቻ ዕቅድ ያዘጋጁ፤ ከፈለጉም በበይነመረብ ተጨማሪ መረጃ ይፈልጉ።',
          )}
        </p>
      </header>
      {children}
      <div className="mt-8">
        <Button asChild variant="link">
          <a href="#notice/example">
            <BookOpen />
            {t('Try the example first', 'መጀመሪያ ምሳሌውን ይመልከቱ')}
          </a>
        </Button>
      </div>
    </div>
  )
}
