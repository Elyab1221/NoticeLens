// PDF.js positions are in page coordinates. Rebuild baselines independently of
// stream order, then find columns before considering soft wraps.
export type Run = { str: string; transform: number[]; height: number; width: number }
type Line = { text: string; x: number; y: number; size: number; end: number }
export const marker = /^(?:[•‣●▪◦–—*-]|\(?\d{1,3}[.)]|[a-z][.)])(?:\s|$)/i
const orphan = /^(?:[•‣●▪◦–—*-]|\(?\d{1,3}[.)]|[a-z][.)])$/i
const softEnd =
  /(?:[,(/&]|\b(?:of|to|in|with|or|and|must|a|an|the|from|minimum|at least|for|by|on|is|are|between))$/i
// Only a complete, stand-alone label is structural. A sentence such as
// "Deadline: 15 March 2027" or "Eligibility requires ..." still carries facts.
export function sectionKind(line: string) {
  if (line.length > 160) return
  const label = line
    .replace(marker, '')
    .replace(/^(?:page|section)\s+\d+(?:\s*(?:of|\/)\s*\d+)?\s*(?:[:.|·–—-]\s*|$)/i, '')
    .replace(/\s*[:?፡]?\s*$/, '')
    .replace(
      /\s+\((?:(?:please )?(?:read|check|review|see)\b[^()\d]{0,40}|continued|overview)\)$/i,
      '',
    )
    .trim()
  if (!label) return line.trim() && !marker.test(line) ? 'other' : undefined
  if (/^(?:overview|(?:program(?:me)? |opportunity )?summary|purpose|አጠቃላይ እይታ|ዓላማ)$/i.test(label))
    return 'overview'
  if (
    /^(?:(?:required |supporting )?(?:application |document )?(?:documents?|packet|attachments|materials|checklist|document packet)|documents (?:to (?:prepare|submit)|required)|የሚያስፈልጉ ሰነዶች)$/i.test(
      label,
    )
  )
    return 'documents'
  if (
    /^(?:applicants? must (?:meet|satisfy) (?:all (?:of )?)?the following (?:criteria|requirements)|who can apply|ብቁነት|የብቁነት መስፈርቶች)$/i.test(
      label,
    )
  )
    return 'eligibility'
  const topics = label.split(/\s*(?:[&,/]| and )\s*/i)
  if (
    !topics.every((topic) =>
      /^(?:(?:applicant |program |academic )?eligibility(?: criteria| requirements)?|(?:academic |application )?requirements|(?:required |supporting )?documents|(?:application |submission )?instructions|how to (?:apply|submit)|selection criteria|benefits|contact(?: us)?|(?:important |key )?dates|(?:key )?timeline|(?:final )?(?:application |submission |registration )?deadlines?|submission|disclaimers?|መስፈርቶች|አስፈላጊ ቀናት)$/i.test(
        topic,
      ),
    )
  )
    return
  return topics.some((t) => /\beligibility\b|^academic requirements$/i.test(t))
    ? 'eligibility'
    : 'other'
}

// The boundary before a complete contact takes a space. A boundary *in*
// an address takes none, including literal hyphens in domains and paths.
export function contactBreak(left: string, right: string) {
  const tail = left.slice(left.lastIndexOf(' ') + 1)
  const head = right.match(/^\S+/)?.[0] || ''
  const address = /^[\w.+%-]+@[\w-]+(?:\.[\w-]+)+[.,;:]?$/
  const web = /^(?:https?:\/\/|www\.)/i
  if (
    /\b(?:e-?mail|contact|to|at|via|visit|link|website|portal|or|address)\s*[:–-]?$/i.test(left) &&
    (address.test(head) || web.test(head))
  )
    return 1
  if (!tail || !head) return
  if (head.startsWith('@') && address.test(tail + head)) return 0
  if (!web.test(tail) && !tail.includes('@')) return
  if (!/^[\w./?#%&=+~-]+[,;:)]?$/.test(head)) return
  if (/^[./?#&=]/.test(head) || /[@/?#%&=_~-]$/.test(tail)) return 0
  // A full stop after a complete address can end a sentence.
  const domain = tail
    .replace(/^https?:\/\//i, '')
    .split('@')
    .at(-1)!
    .split('/')[0]
  if (
    tail.endsWith('.') &&
    (/^[a-z]{2,8}[/?#]/.test(head) ||
      (!domain.slice(0, -1).includes('.') && /^[a-z]{2,8}\b/.test(head)) ||
      (/^(?:org|edu|gov|net|com|ac|co|io|[a-z]{2})(?:[.;,]|$)/.test(head) &&
        !/\.[a-z]{2,3}\.$/.test(domain)))
  )
    return 0
  if (!domain.includes('.') && /^[\w-]+\.[\w-]+/.test(head)) return 0
}

// PDF producers often emit the decimal, thousands separator and percent
// sign as their own glyph runs, sometimes with extra character spacing.
function numericJoin(left: string, right: string) {
  if (orphan.test(left) || /\d{4}\.$/.test(left)) return false
  return (
    (/\d$/.test(left) && /^(?:%|[,.]\d|[,.]$)/.test(right)) ||
    (/\d[,.]$/.test(left) && /^\d/.test(right))
  )
}

function baselines(runs: Run[]) {
  const ordered: Line[] = []
  for (const run of runs) {
    if (!run.str.trim()) continue
    const [, , , , x, y] = run.transform
    const size = Math.abs(run.height) || Math.hypot(run.transform[0], run.transform[1]) || 12
    ordered.push({ text: run.str, x, y, end: x + run.width, size })
  }
  ordered.sort((a, b) => b.y - a.y || a.x - b.x)
  const rows: Line[][] = []
  for (const run of ordered) {
    const row = rows.at(-1)
    if (row && Math.abs(row[0].y - run.y) < Math.min(row[0].size, run.size) * 0.31) row.push(run)
    else rows.push([run])
  }
  const lines: Line[] = []
  for (const row of rows) {
    let last: Line | undefined
    for (const run of row.sort((a, b) => a.x - b.x)) {
      const gap = last ? run.x - last.end : Infinity
      const size = Math.max(last?.size ?? 0, run.size)
      if (!last || gap > size * (orphan.test(last.text.trim()) ? 4 : 2.35)) {
        last = { ...run }
        lines.push(last)
        continue
      }
      if (Math.abs(last.x - run.x) < 0.1 * size && last.text.trim() === run.text.trim()) continue
      const space =
        gap > size * 0.085 ||
        /\s$/.test(last.text) ||
        /^\s/.test(run.text) ||
        orphan.test(last.text.trim())
      const left = last.text.trimEnd()
      const right = run.text.trimStart()
      const attached =
        gap < size * 0.55 && (numericJoin(left, right) || contactBreak(left, right) === 0)
      last.text = left + (space && !attached ? ' ' : '') + right
      last.size = size
      last.end = Math.max(run.end, last.end)
    }
  }
  for (const line of lines) line.text = line.text.replace(/[ \t]+/g, ' ').trim()
  return lines
}

// Require a repeated right margin, vertically overlapping blocks and a real
// gutter. A spanning heading or footer separates independent reading regions.
function blocks(lines: Line[], size: number): Line[][] {
  if (lines.length < 4) return [lines]
  const left = lines.reduce((v, l) => Math.min(v, l.x), Infinity)
  const starts = new Map<number, number>()
  for (const line of lines)
    if (line.x - left > size * 8) {
      const start = Math.round(line.x / size) * size
      starts.set(start, (starts.get(start) || 0) + 1)
    }
  for (const [start, n] of [...starts].sort((a, b) => b[1] - a[1]).slice(0, 10)) {
    if (n < 2) continue
    const split = start - size * 0.65
    const right = lines.filter((l) => l.x >= split)
    const leftCol = lines.filter((l) => l.end <= split - size * 0.45)
    if (leftCol.length < 2 || right.length < 2) continue
    const top = Math.min(leftCol[0].y, right[0].y)
    const bottom = Math.max(leftCol.at(-1)!.y, right.at(-1)!.y)
    if (top - bottom < size * 0.8) continue
    const result: Line[][] = []
    let a: Line[] = [],
      b: Line[] = []
    let paired = false
    function flush() {
      if (
        a.length &&
        b.length &&
        Math.min(a[0].y, b[0].y) >= Math.max(a.at(-1)!.y, b.at(-1)!.y) - size * 0.4
      ) {
        result.push(a, b)
        if (a.length + b.length >= 4) paired = true
      } else if (a.length || b.length) result.push([...a, ...b].sort((u, v) => v.y - u.y))
      a = []
      b = []
    }
    for (const line of lines) {
      if (line.x >= split) b.push(line)
      else if (line.end <= split - size * 0.45) a.push(line)
      else {
        flush()
        result.push([line])
      }
    }
    flush()
    if (paired) return result
  }
  return [lines]
}

// Abbreviations inside a date are not sentence boundaries. Keep a
// parenthesized second calendar next to the date it verifies.
export function dateContinuation(left: string, right: string) {
  // A wrapped clock continues its date, including a PDF line break
  // after the year or AM/PM. Do not attach an unrelated time row.
  if (
    /\b\d{4}(?:\s+(?:E\.?C\.?|G\.?C\.?))?[)\]]?[,;]?(\s+at)?$/i.test(left) &&
    /^(?:at\s+|በ\s*)?(?:\d{1,2}:\d{2}|\d{1,2}\s*[ap]\.?m\b|noon\b|midnight\b)/i.test(right) &&
    (/^(?:at\s|በ)/i.test(right) || /\bat$/i.test(left))
  )
    return true
  if (
    /(?:\d{1,2}:\d{2}|\d\s*[ap]\.?m\.?)$/i.test(left) &&
    /^(?:EAT|UTC|GMT|East Africa(?:n)? Time|[ECMP][SD]T|CET|IST|BST)\b/i.test(right)
  )
    return true
  return (
    (/\b(?:Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.$/i.test(left) &&
      /^\d{1,2}\b/.test(right)) ||
    (/(?:\b\d{4}|\b[EG]\.?\s*C\.?|ዓ\.?ም\.?|እ\.?ኤ\.?አ\.?)$/i.test(left) &&
      /^[([]\s*(?:\d|[\p{L}]+\s+\d)/u.test(right))
  )
}

// Without coordinates (pastes and OCR), allow only strong linguistic
// continuations within a paragraph. Preserve all original source whitespace.
export function textContinuation(left: string, right: string) {
  if (marker.test(right) || sectionKind(right) || sectionKind(left)) return false
  if (orphan.test(left) || contactBreak(left, right) === 1) return true
  if (/[.!?።;]$/.test(left)) return false
  return (
    (marker.test(left) && left.length > 24 && /^[a-z]/.test(right)) ||
    softEnd.test(left) ||
    /^(?:of|and|or|in|to|with|for|from|by|across|including)\b/.test(right) ||
    (/\b(?:grade|gpa|average|score|minimum|maximum|at least)$/i.test(left) && /^\d/.test(right))
  )
}

function continues(
  prev: Line,
  line: Line,
  start: Line,
  leading: number,
  contact: ReturnType<typeof contactBreak>,
) {
  const size = Math.max(prev.size, line.size),
    gap = (prev.y - line.y) / size
  if (
    gap < 0.45 ||
    gap > 2.6 ||
    Math.abs(line.size - prev.size) > size * 0.18 ||
    marker.test(line.text)
  )
    return false
  const hanging = marker.test(start.text)
  if (
    Math.abs(start.x - line.x) > size * (hanging ? 4.2 : 2.2) ||
    sectionKind(prev.text) ||
    sectionKind(line.text)
  )
    return false
  const itemWrap =
    hanging &&
    !/[.!?።;:]$/.test(prev.text) &&
    (prev.text.length > 24 || line.x > start.x + size * 0.5) &&
    /^[a-z]/.test(line.text)
  // Accommodate widely spaced body text only with a repeated baseline
  // interval in this column and positive evidence of a continuation.
  if (
    gap > 2.05 &&
    (!leading ||
      Math.abs(leading - gap) > 0.21 ||
      !(
        contact !== undefined ||
        itemWrap ||
        textContinuation(prev.text, line.text) ||
        dateContinuation(prev.text, line.text) ||
        numericJoin(prev.text, line.text) ||
        /[‐\u00ad-]$/.test(prev.text)
      ))
  )
    return false
  if (
    contact !== undefined ||
    itemWrap ||
    orphan.test(prev.text) ||
    dateContinuation(prev.text, line.text) ||
    numericJoin(prev.text, line.text)
  )
    return true
  if (/[.!?።;]$/.test(prev.text) && !/\b(?:Mr|Dr|min|e\.g|No)\.$/i.test(prev.text)) return false
  if (/[:፡]$/.test(prev.text))
    return (
      /^(?:\d|[a-z])/.test(line.text) && !/^(?:[A-Z ]+|Eligibility|Documents):$/i.test(prev.text)
    )
  if (
    /[‐\u00ad-]$/.test(prev.text) ||
    softEnd.test(prev.text) ||
    /^\(\s*(?:\d|[\p{L}]+\s+\d)/u.test(line.text)
  )
    return true
  if (/^(?:of|and|or|in|to|with|for|from|by|across|including)\b/.test(line.text)) return true
  if (gap > 1.68) return false
  return (
    /^[a-z]/.test(line.text) ||
    (/^[\u1200-\u137f]/.test(line.text) && prev.text.length > 27) ||
    (prev.text.length > 51 && !/^(?:[A-Z][a-z]+ )?[A-Z][\w ]+:/.test(line.text))
  )
}
function separator(prev: string, next: string) {
  if (numericJoin(prev, next)) return 0
  if (prev.endsWith('\u00ad')) return -1
  if (/[\p{L}][‐-]$/u.test(prev) && /^[a-z]/.test(next)) {
    // Keep common compound words, such as full-time and merit-based.
    return /\b(?:full|part|well|non|pre|post|co|self|low|high|long|short|first|second|third|one|two|three|four|five)-$/i.test(
      prev,
    ) || /^(?:based|specific|related|term|time)\b/.test(next)
      ? 0
      : -1
  }
  return 1
}

export function readRuns(runs: Run[]) {
  const lines = baselines(runs)
  const median = lines.map((l) => l.size).sort((a, b) => a - b)[Math.floor(lines.length / 2)] || 12
  let largest: Line | undefined
  for (const line of lines) {
    if (
      line.text.length >= 4 &&
      line.text.length <= 140 &&
      line.size >= median * 1.28 &&
      !line.text.endsWith('!') &&
      (!largest || line.size > largest.size)
    )
      largest = line
  }
  let heading = largest?.text
  if (largest) {
    const next = lines[lines.indexOf(largest) + 1]
    if (next && next.size > median * 1.2 && /^(for|in|of|and|at|to|20\d\d)\b/i.test(next.text))
      heading += ' ' + next.text
  }
  let text = ''
  const positions: [number, number, number][] = []
  const columns = blocks(lines, median)
  const rawText = columns
    .flat()
    .map((line) => line.text)
    .join('\n')
  for (const col of columns) {
    const gaps = col
      .slice(1)
      .map((line, i) => (col[i].y - line.y) / Math.max(line.size, col[i].size))
      .filter((gap) => gap >= 0.45 && gap <= 2.6)
      .sort((a, b) => a - b)
    const leading = gaps.length >= 2 ? gaps[Math.floor((gaps.length - 1) / 2)] : 0
    let start = col[0]
    let paragraph = text.length
    for (const [i, line] of col.entries()) {
      // A long address may already span two physical lines. Consult only
      // the current paragraph, still checking the geometry of each line.
      const contact = i
        ? contactBreak(text.slice(Math.max(paragraph, text.length - 512)), line.text)
        : undefined
      if (i && continues(col[i - 1], line, start, leading, contact)) {
        const sep = contact ?? separator(col[i - 1].text, line.text)
        if (sep < 0) text = text.slice(0, -1)
        else if (sep) text += ' '
      } else {
        if (text) text += '\n'
        start = line
        paragraph = text.length
      }
      positions.push([text.length, line.x, line.y])
      text += line.text
    }
  }
  return { text, heading, positions, ...(rawText === text ? {} : { rawText }) }
}

export function suspiciousLayout(text: string) {
  const seen = new Set<string>()
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    if (
      orphan.test(line) ||
      /^(?:of|and|or|to|with|across|in)\s+/.test(line) ||
      /^(?:[$€£]\s*[\d,.]+|[\d,.]+\s*(?:ETB|USD|birr|%))\.?$/i.test(line) ||
      /(?:\b(?:minimum|maximum|at least|no more than|average of|gpa of|grade of|score of|must be)|[<>≥≤])\s*$/i.test(
        line,
      ) ||
      (line.length >= 15 && seen.has(line))
    )
      return true
    seen.add(line)
  }
  return false
}
