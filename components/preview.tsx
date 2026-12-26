'use client'
import { sourceReference } from '@/lib/types'
import { useEffect, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  FileText,
  Download,
  X,
  ScanText,
  BookOpen,
} from 'lucide-react'
import { Button } from './ui/button'
import { useLanguage, SamplePaper, ProcessingState } from './common'
import { renderPDF } from '@/lib/extract'
import type { Fact, Notice } from '@/lib/types'
import { sourceStatus } from '@/lib/types'
export function EvidencePanel({
  fact: f,
  notice: n,
  clear,
}: {
  fact: Fact
  notice: Notice
  clear: () => void
}) {
  const { t } = useLanguage()
  return (
    <aside className="evidence-panel" aria-live="polite">
      <div>
        <b>
          <ScanText />
          {t('Source', 'ምንጭ')} · {sourceReference(n, f.page, t)}
        </b>
        <Button
          variant="ghost"
          size="icon"
          onClick={clear}
          aria-label={t('Close evidence', 'ምንጩን ዝጋ')}
        >
          <X />
        </Button>
      </div>
      <blockquote lang={n.language}>{f.quote}</blockquote>
      <small>{sourceStatus(f, n, t)}</small>
      {f.note && (
        <p className="subtle">
          {n.provider ? t('AI explanation', 'የAI ማብራሪያ') : t('Explanation', 'ማብራሪያ')} · {f.note}
        </p>
      )}
    </aside>
  )
}

function HighlightText({ text, quote }: { text: string; quote?: string }) {
  const mark = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = mark.current
    if (!el) return
    const frame = el.closest('.sheet-scroll')
    const focusPassage = () => {
      if (!frame?.clientHeight) return
      const start = el.getBoundingClientRect().top - frame.getBoundingClientRect().top
      frame.scrollTop += start - frame.clientHeight * 0.32
    }
    focusPassage()
    const observer = new ResizeObserver(focusPassage)
    if (frame) observer.observe(frame)
    return () => observer.disconnect()
  }, [text, quote])
  if (!quote) return <>{text}</>
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = new RegExp(quote.trim().split(/\s+/).map(escape).join('\\s+')).exec(text)
  if (!match) return <>{text}</>
  return (
    <>
      {text.slice(0, match.index)}
      <mark ref={mark}>{match[0]}</mark>
      {text.slice(match.index + match[0].length)}
    </>
  )
}
export function DocumentPreview({
  notice: n,
  selected,
  page,
  setPage,
  textMode,
  setTextMode,
  clear,
}: {
  notice: Notice
  selected?: Fact
  page: number
  setPage: (p: number) => void
  textMode: boolean
  setTextMode: (s: boolean) => void
  clear: () => void
}) {
  const { t } = useLanguage()
  const [zoom, scale] = useState(1)
  const [url, setUrl] = useState('')
  const [state, setState] = useState('loading')
  const view = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const file = n.original
  const isPDF = file?.name.toLowerCase().endsWith('.pdf')
  const p = n.pages[page - 1]
  useEffect(() => {
    if (!file) return
    const link = URL.createObjectURL(file)
    setUrl(link)
    return () => URL.revokeObjectURL(link)
  }, [file])
  useEffect(() => {
    if (!file || !isPDF || textMode) return
    let active = true
    setState('loading')
    const temp = document.createElement('canvas')
    renderPDF(file, page, temp)
      .then(() => {
        if (!active || !canvas.current) return
        const c = canvas.current
        c.width = temp.width
        c.height = temp.height
        c.getContext('2d')!.drawImage(temp, 0, 0)
        setState('ready')
      })
      .catch(() => {
        if (active) setState('failed')
      })
    return () => {
      active = false
    }
  }, [file, page, isPDF, textMode])
  useEffect(() => {
    if (!selected) view.current?.scrollTo(0, 0)
  }, [page, textMode, selected])
  function go(delta: number) {
    clear()
    setPage(page + delta)
  }
  return (
    <section className="preview" aria-label={t('Original document', 'ዋናው ሰነድ')}>
      <div className="viewer-bar">
        {n.sourceKind === 'text' ? (
          <span className="text-source-label">{t('Pasted text', 'የተለጠፈ ጽሑፍ')}</span>
        ) : (
          <div className="switch" aria-label={t('Viewer mode', 'የንባብ ዓይነት')} role="group">
            <button aria-pressed={!textMode} onClick={() => setTextMode(false)}>
              <FileText />
              {t('Original', 'ዋና ሰነድ')}
            </button>
            <button aria-pressed={textMode} onClick={() => setTextMode(true)}>
              <BookOpen />
              {t('Text', 'ጽሑፍ')}
            </button>
          </div>
        )}
        <div className="tools">
          <Button
            variant="ghost"
            size="icon"
            title={t('Zoom out', 'አሳንስ')}
            aria-label={t('Zoom out', 'አሳንስ')}
            disabled={zoom <= 0.85}
            onClick={() => scale((z) => Math.round((z - 0.15) * 100) / 100)}
          >
            <ZoomOut />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            title={t('Zoom in', 'አሳድግ')}
            aria-label={t('Zoom in', 'አሳድግ')}
            disabled={zoom >= 2.05}
            onClick={() => scale((z) => Math.round((z + 0.15) * 100) / 100)}
          >
            <ZoomIn />
          </Button>
          {file && url && (
            <Button size="icon" variant="ghost" asChild>
              <a
                href={url}
                download={file.name}
                title={t('Download original', 'ሰነዱን አውርድ')}
                aria-label={t('Download original', 'ሰነዱን አውርድ')}
              >
                <Download />
              </a>
            </Button>
          )}
        </div>
      </div>
      <div
        className="sheet-scroll"
        ref={view}
        tabIndex={0}
        role="region"
        aria-label={
          n.sourceKind === 'text' ? sourceReference(n, page, t) : t('Page content', 'የገጹ ይዘት')
        }
      >
        {textMode ? (
          <article lang={n.language} className="source-text" style={{ fontSize: zoom + 'rem' }}>
            <HighlightText
              text={p.text || t('No readable text on this page.', 'በዚህ ገጽ ላይ ሊነበብ የሚችል ጽሑፍ የለም።')}
              quote={selected?.quote}
            />
          </article>
        ) : (
          <div className="media" style={{ width: zoom * 100 + '%' }}>
            {!file && n.id !== 'example' ? (
              <p className="p-5">
                {t(
                  'The original file is on another device. Switch to Text to read this copy.',
                  'ዋናው ፋይል በሌላ መሣሪያ ላይ ነው። ለማንበብ ጽሑፍ ይምረጡ።',
                )}
              </p>
            ) : !file ? (
              <SamplePaper highlight={selected?.quote} />
            ) : isPDF ? (
              <>
                {state === 'loading' && (
                  <ProcessingState>{t('Rendering page…', 'ገጹን በማሳየት ላይ…')}</ProcessingState>
                )}
                {state === 'failed' && (
                  <p>
                    {t(
                      'Preview unavailable. Switch to text or download the original.',
                      'ቅድመ ዕይታ አልተገኘም። ጽሑፉን ይዩ ወይም ያውርዱ።',
                    )}
                  </p>
                )}
                <canvas
                  aria-label={t('PDF page ', 'የPDF ገጽ ') + page}
                  role="img"
                  hidden={state !== 'ready'}
                  ref={canvas}
                />
              </>
            ) : (
              url && <img src={url} alt={n.title} />
            )}
          </div>
        )}
      </div>
      {n.sourceKind === 'text' ? (
        <div className="page-control">{sourceReference(n, page, t)}</div>
      ) : (
        <div className="page-control">
          <Button
            size="icon"
            variant="ghost"
            disabled={page <= 1}
            onClick={() => go(-1)}
            aria-label={t('Previous page', 'ያለፈው ገጽ')}
          >
            <ChevronLeft />
          </Button>
          <span aria-live="polite">
            {t('Page', 'ገጽ')} {page} / {n.pages.length}
            {p.ocr ? ' · OCR' : ''}
          </span>
          <Button
            size="icon"
            variant="ghost"
            disabled={page >= n.pages.length}
            onClick={() => go(1)}
            aria-label={t('Next page', 'ቀጣይ ገጽ')}
          >
            <ChevronRight />
          </Button>
        </div>
      )}
    </section>
  )
}
