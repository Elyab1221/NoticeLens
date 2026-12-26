'use client'
import { useEffect, useRef, useState } from 'react'
import { Upload, ArrowRight, ShieldCheck, FileText, BookOpen } from 'lucide-react'
import { ErrorState, ProcessingState, useLanguage } from './common'
import { Button } from './ui/button'
import { analyzeLocal } from '@/lib/analysis'
import {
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
  const [error, setError] = useState('')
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
  function fail(e: unknown) {
    setError(
      errors[e instanceof Error ? e.message : ''] ||
        t(
          'This file could not be opened. Try an unlocked, undamaged copy or a clear photo.',
          'ፋይሉ አልተከፈተም። ሌላ ቅጂ ወይም ግልጽ ፎቶ ይሞክሩ።',
        ),
    )
  }
  function reset() {
    seq.current++
    controller.current?.abort()
    controller.current = null
    report(undefined)
    setFile(undefined)
    setScanLanguage('both')
    setPreview('')
    setError('')
    setPdfCount(0)
  }
  async function choose(files: FileList | null) {
    if (!files?.length) return
    reset()
    if (files.length !== 1) {
      setError(t('Choose one file at a time.', 'አንድ ፋይል ብቻ ይምረጡ።'))
      return
    }
    const f = files[0],
      token = seq.current
    try {
      report({ stage: 'checking' })
      const kind = await validateFile(f)
      if (token !== seq.current) return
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
        const notice = analyzeLocal(pages, file)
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

export function DocumentUploader({
  upload,
  keyControl,
}: {
  upload: Upload
  keyControl: React.ReactNode
}) {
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
    if (file || status) return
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
  }, [file, status, choose])
  return (
    <div>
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
              {readableBytes(file.size)}{' '}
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
            'Text is read on this device. You decide whether to send it to Gemini.',
            'ጽሑፉ በዚህ መሣሪያ ይነበባል። ለGemini መላክ የእርስዎ ምርጫ ነው።',
          )}
        </p>
        {!status && keyControl}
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
