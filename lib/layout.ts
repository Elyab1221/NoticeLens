// Keep PDF content-stream order (important for columns). Infer soft line wraps
// from baselines, indent and type size, without sorting unrelated text blocks.
export type Run = { str: string; transform: number[]; height: number; width: number }
type Line = { text: string; x: number; y: number; size: number; end: number }
export function readRuns(runs: Run[]) {
  const lines: Line[] = []
  for (const run of runs) {
    const str = run.str.trim()
    if (!str) continue
    const [x, y] = run.transform.slice(4)
    const size = run.height || Math.hypot(...run.transform.slice(0, 2)) || 12
    const last = lines.at(-1)
    if (last && Math.abs(last.y - y) < size * 0.25 && x >= last.x && x - last.end < size * 3) {
      const space = x - last.end > size * 0.08 || /^\s/.test(run.str) || /[•]$/.test(last.text)
      last.text += (space ? ' ' : '') + str
      last.size = Math.max(last.size, size)
      last.end = x + run.width
    } else lines.push({ text: str, x, y, size, end: x + run.width })
  }
  const median = lines.map((r) => r.size).sort((a, b) => a - b)[Math.floor(lines.length / 2)]
  const largest = lines.reduce<Line | undefined>((best, line) => {
    if (
      line.text.length < 4 ||
      line.text.length > 140 ||
      line.size < median * 1.28 ||
      line.text.endsWith('!')
    )
      return best
    return !best || line.size > best.size ? line : best
  }, undefined)
  let heading = largest?.text
  if (largest) {
    const next = lines[lines.indexOf(largest) + 1]
    if (next && next.size > median * 1.2 && /^(for|in|of|and|at|to|20\d\d)\b/i.test(next.text))
      heading += ' ' + next.text
  }
  const paragraphs: string[] = []
  for (const [i, line] of lines.entries()) {
    const prev = lines[i - 1]
    const wrap =
      prev &&
      prev.y > line.y &&
      prev.y - line.y < line.size * 1.62 &&
      Math.abs(line.x - prev.x) < line.size * 2.2 &&
      Math.abs(line.size - prev.size) < line.size * 0.12 &&
      !/[.!?:።፡]$/.test(prev.text) &&
      !/^(?:[•-]|\d+[.)])\s/.test(line.text) &&
      (/^[a-z]/.test(line.text) || prev.text.length > 58 || prev.text.endsWith('-'))
    if (wrap) {
      const last = paragraphs.at(-1)!
      paragraphs[paragraphs.length - 1] =
        last.endsWith('-') && /^[a-z]/.test(line.text)
          ? last.slice(0, -1) + line.text
          : last + ' ' + line.text
    } else paragraphs.push(line.text)
  }
  return {
    text: paragraphs
      .join('\n')
      .replace(/[ \t]+/g, ' ')
      .trim(),
    heading,
  }
}
