'use client'
import { useEffect, useRef, useState } from 'react'
import { Upload, ArrowRight, ShieldCheck, FileText, BookOpen } from 'lucide-react'
import { ErrorState, ProcessingState, useLanguage } from './common'
import { Button } from './ui/button'
import { analyzeLocal } from '@/lib/analysis'
import { extract, renderPDF, validateFile } from '@/lib/extract'
import { readableBytes } from '@/lib/database'
import type { Notice } from '@/lib/types'
export function DocumentUploader({ onComplete }: { onComplete: (n: Notice) => void }) {
  const { t } = useLanguage()
  const input = useRef<HTMLInputElement>(null)
  const controller = useRef<AbortController | null>(null)
  const [drag, setDrag] = useState(false)
  const [file, setFile] = useState<File>()
  const [status, setStatus] = useState('')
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
    setStatus('')
    setFile(undefined)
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
      setStatus(t('Checking the file…', 'ፋይሉን በማረጋገጥ ላይ…'))
      const kind = await validateFile(f)
      if (token !== seq.current) return
      if (kind === 'pdf') {
        const canvas = document.createElement('canvas')
        const count = await renderPDF(f, 1, canvas)
        if (token !== seq.current) return
        setPdfCount(count)
        setPreview(canvas.toDataURL('image/jpeg', 0.7))
      } else {
        const { imagePreview } = await import('@/lib/extract')
        const data = await imagePreview(f)
        if (token !== seq.current) return
        setPreview(data)
      }
      setFile(f)
    } catch (e) {
      if (token === seq.current) fail(e)
    } finally {
      if (token === seq.current) setStatus('')
    }
  }
  async function read() {
    if (!file) return
    const abort = new AbortController()
    controller.current = abort
    const token = seq.current
    setError('')
    setStatus(t('Reading your document…', 'ሰነዱን በማንበብ ላይ…'))
    const timer = setTimeout(() => {
      if (seq.current === token) {
        reset()
        fail(Error('timeout'))
      }
    }, 150000)
    try {
      const pages = await extract(
        file,
        (stage, i, n, percent) => {
          if (token !== seq.current) return
          setStatus(
            (stage === 'ocr'
              ? t('Reading scan', 'ምስሉን በማንበብ ላይ')
              : t('Reading text', 'ጽሑፍ በማንበብ ላይ')) +
              ' · ' +
              i +
              ' / ' +
              n +
              (percent === undefined ? '' : ' · ' + percent + '%'),
          )
        },
        abort.signal,
      )
      if (token === seq.current) onComplete(analyzeLocal(pages, file))
    } catch (e) {
      if (token === seq.current) fail(e)
    } finally {
      clearTimeout(timer)
      if (token === seq.current) setStatus('')
    }
  }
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
              : t('Drop a notice here', 'ማስታወቂያዎን እዚህ ያስቀምጡ')}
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
      <p className="note">
        <ShieldCheck />
        {t(
          'Text is read on this device. You decide whether to send it to Gemini.',
          'ጽሑፉ በዚህ መሣሪያ ይነበባል። ለGemini መላክ የእርስዎ ምርጫ ነው።',
        )}
      </p>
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
            'Start with a notice, a scholarship announcement or an application form.',
            'የትምህርት ዕድል፣ ማስታወቂያ ወይም የማመልከቻ ቅጽ ይምረጡ።',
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
