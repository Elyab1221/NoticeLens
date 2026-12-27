import type { PageData } from './types'
import { readRuns, type Run } from './layout'
import type { PDFDocumentLoadingTask, PDFPageProxy } from 'pdfjs-dist'

export const MAX_BYTES = 12 * 1024 * 1024
const MAX_PAGES = 20,
  MAX_SCAN_PAGES = 8
export const MAX_TEXT = 120_000
export async function validateFile(f: File) {
  if (!f.size) throw Error('empty')
  if (f.size > MAX_BYTES) throw Error('size')
  const b = new Uint8Array(await f.slice(0, 12).arrayBuffer())
  const kind =
    b[0] === 255 && b[1] === 216 && b[2] === 255
      ? 'jpeg'
      : b.slice(0, 8).join() === '137,80,78,71,13,10,26,10'
        ? 'png'
        : String.fromCharCode(...b.slice(0, 5)) === '%PDF-'
          ? 'pdf'
          : ''
  const ext = f.name.toLowerCase().split('.').pop()?.replace(/^jpg$/, 'jpeg')
  if (
    !kind ||
    kind !== ext ||
    (f.type && f.type !== (kind === 'pdf' ? 'application/pdf' : 'image/' + kind))
  )
    throw Error('format')
  return kind
}
async function loadPDF(file: File) {
  const pdf = await import('pdfjs-dist')
  pdf.GlobalWorkerOptions.workerSrc = '/engine/pdf.worker.min.mjs'
  const root = location.origin + '/engine/'
  const task = pdf.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    verbosity: 0,
    maxImageSize: 20000000,
    canvasMaxAreaInBytes: 32_000_000,
    standardFontDataUrl: root + 'standard_fonts/',
    wasmUrl: root + 'wasm/',
    cMapUrl: root + 'cmaps/',
    cMapPacked: true,
  })
  task.onPassword = () => {
    void task.destroy()
  }
  return task
}
async function draw(page: PDFPageProxy, canvas: HTMLCanvasElement, pixels: number) {
  const { width, height } = page.getViewport({ scale: 1 })
  const scale = Math.min(pixels / Math.max(width, height), Math.sqrt(4_000_000 / (width * height)))
  const viewport = page.getViewport({ scale })
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  await page.render({ canvas, viewport }).promise
}
export async function renderPDF(file: File, pageNumber: number, canvas: HTMLCanvasElement) {
  const task = await loadPDF(file)
  try {
    const doc = await task.promise
    if (doc.numPages > MAX_PAGES) throw Error('pages')
    await draw(await doc.getPage(pageNumber), canvas, 1700)
    return doc.numPages
  } finally {
    await task.destroy()
  }
}

export async function imagePreview(f: File) {
  const canvas = await readImage(f)
  return canvas.toDataURL('image/jpeg', 0.7)
}
async function readImage(file: File, forScan = false) {
  // Bound decoded image memory, including compressed images with unusual dimensions.
  const b = new DataView(await file.slice(0, 1048576).arrayBuffer())
  let width = 0,
    height = 0
  if (b.getUint8(0) === 137) {
    width = b.getUint32(16)
    height = b.getUint32(20)
  } else {
    for (let i = 2; i + 9 < b.byteLength;) {
      if (b.getUint8(i) !== 255) break
      const marker = b.getUint8(i + 1),
        length = b.getUint16(i + 2)
      if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker)) {
        height = b.getUint16(i + 5)
        width = b.getUint16(i + 7)
        break
      }
      if (length < 2) break
      i += length + 2
    }
  }
  if (!width || !height) throw Error('unreadable')
  if (width * height > 24000000 || Math.max(width, height) > 12000) throw Error('pixels')
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  // Small screenshots often have 10–12px letters. Enlarge only the OCR
  // input; keep the original available for verification and bound memory.
  const edge = Math.max(bitmap.width, bitmap.height)
  const scale = forScan
    ? Math.min(2.5, Math.max(1, 1400 / edge), 2400 / edge)
    : Math.min(1, 800 / edge)
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas
}
export type ScanLanguage = 'both' | 'eng' | 'amh'
export type ScanStage = 'text' | 'engine' | 'languages' | 'ocr'
type Progress = (stage: ScanStage, page: number, total: number, progress?: number) => void

// The first scan can fetch several MB of recognition data on a slow connection.
// Pause the processing budget for that one setup, without giving each page or
// progress callback another full timeout. Cancel must settle even during startup.
export async function extractWithLimits(
  file: File,
  report: Progress,
  job: AbortController,
  language: ScanLanguage = 'both',
) {
  const { signal } = job
  signal.throwIfAborted()
  let processing = 150_000
  const setupLimit = 10 * 60_000
  let started = performance.now()
  let setup = false
  const timeout = () => job.abort(Error(setup ? 'engine' : 'timeout'))
  let timer = setTimeout(timeout, processing)
  const track: Progress = (stage, page, total, progress) => {
    if (signal.aborted) return
    const loading = stage === 'engine' || stage === 'languages'
    if (loading !== setup) {
      clearTimeout(timer)
      const now = performance.now()
      if (loading) processing = Math.max(0, processing - (now - started))
      else started = now
      setup = loading
      timer = setTimeout(timeout, loading ? setupLimit : processing)
    }
    report(stage, page, total, progress)
  }

  let cancel: () => void
  const stopped = new Promise<never>((_, reject) => {
    cancel = () => reject(signal.reason)
    signal.addEventListener('abort', cancel, { once: true })
  })
  try {
    return await Promise.race([extract(file, track, signal, language), stopped])
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel!)
  }
}

export async function extract(
  file: File,
  report: Progress,
  signal: AbortSignal,
  language: ScanLanguage = 'both',
) {
  const kind = await validateFile(file)
  const pages: PageData[] = []
  let job: PDFDocumentLoadingTask | undefined,
    worker: import('tesseract.js').Worker | undefined,
    scans = 0,
    count = 0,
    page = 1,
    total = 1
  const stop = () => {
    void worker?.terminate()
    void job?.destroy()
  }
  signal.addEventListener('abort', stop, { once: true })
  const add = (p: PageData) => {
    count += p.text.length
    if (count > MAX_TEXT) throw Error('length')
    pages.push(p)
  }
  async function scan(canvas: HTMLCanvasElement) {
    if (++scans > MAX_SCAN_PAGES) throw Error('scans')
    signal.throwIfAborted()
    if (!worker) {
      report('engine', page, total)
      const { createWorker, OEM } = await import('tesseract.js')
      signal.throwIfAborted()
      const path = location.origin + '/engine'
      try {
        const options = {
          workerPath: path + '/ocr.js',
          workerBlobURL: false,
          corePath: path,
          langPath: path,
          gzip: false,
          cachePath: 'nl-ocr-v1',
        }
        worker = await new Promise<import('tesseract.js').Worker>((resolve, reject) => {
          createWorker(language === 'both' ? ['eng', 'amh'] : [language], OEM.LSTM_ONLY, {
            ...options,
            logger: (p) => {
              if (signal.aborted) return
              if (p.status === 'loading language traineddata') report('languages', page, total)
              if (p.status === 'recognizing text')
                report('ocr', page, total, Math.round(p.progress * 100))
            },
            errorHandler: reject,
          }).then(resolve, reject)
        })
      } catch {
        throw Error('engine')
      }
    }
    signal.throwIfAborted()
    report('ocr', page, total)
    const { data } = await worker.recognize(canvas)
    canvas.width = canvas.height = 1
    const text = data.confidence >= 30 ? data.text.trim() : ''
    add({ text, ocr: true, confidence: data.confidence })
  }
  try {
    signal.throwIfAborted()
    if (kind === 'pdf') {
      job = await loadPDF(file)
      const doc = await job.promise
      total = doc.numPages
      if (!total || total > MAX_PAGES) throw Error('pages')
      for (; page <= total; page++) {
        signal.throwIfAborted()
        report('text', page, total)
        const p = await doc.getPage(page)
        const content = await p.getTextContent()
        let length = 0
        const runs: Run[] = []
        for (const item of content.items) {
          if ('str' in item) {
            runs.push(item)
            length += item.str.length
          }
          if (length > MAX_TEXT) throw Error('length')
        }
        const { text, ...layout } = readRuns(runs)
        if ((text.match(/[\p{L}\p{N}]/gu)?.length || 0) < 12) {
          const canvas = document.createElement('canvas')
          await draw(p, canvas, 2100)
          await scan(canvas)
        } else add({ text, ocr: false, ...layout })
        p.cleanup()
      }
    } else await scan(await readImage(file, true))
    if (!pages.some((p) => (p.text.match(/\p{L}/gu)?.length || 0) >= 5)) throw Error('unreadable')
    return pages
  } finally {
    signal.removeEventListener('abort', stop)
    stop()
  }
}
