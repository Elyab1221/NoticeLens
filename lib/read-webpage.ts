import { Parser } from 'htmlparser2'
import { compact } from './analysis'
import { website } from './research'

// Parse text and metadata only. No DOM insertion, linked resources, scripts or network reads.
export function readWebpage(html: string) {
  if (!html || html.length > 2000000) throw Error('size')
  const ignored = new Set([
    'script',
    'style',
    'noscript',
    'svg',
    'form',
    'nav',
    'footer',
    'aside',
    'iframe',
    'template',
    'object',
  ])
  const blocks = new Set([
    'p',
    'div',
    'li',
    'article',
    'section',
    'tr',
    'br',
    'dd',
    'dt',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
  ])
  let skip = 0,
    title = '',
    url = '',
    published = '',
    heading = false,
    inBody = false,
    focus = 0
  let body = '',
    main = ''
  const append = (s: string) => {
    if (heading) title += s
    if (inBody) body += s
    if (focus) main += s
  }
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (ignored.has(tag)) skip++
      if (skip) return
      if (tag === 'title') heading = true
      if (tag === 'body') inBody = true
      if (tag === 'main' || tag === 'article') focus++
      if (blocks.has(tag)) append('\n')
      if (tag === 'link' && attrs.rel === 'canonical' && website(attrs.href)) url = attrs.href
      if (tag === 'td' || tag === 'th') append(' ')
      if (
        !published &&
        tag === 'time' &&
        /(?:^|\s)published(?:$|\s)/.test(attrs.class || '') &&
        /^\d{4}-\d\d-\d\d/.test(attrs.datetime || '')
      )
        published = attrs.datetime.slice(0, 10)
      if (tag === 'meta') {
        const key = attrs.property || attrs.name
        if (!url && key === 'og:url' && website(attrs.content)) url = attrs.content
        if (
          ['article:published_time', 'datePublished', 'date'].includes(key) &&
          /^\d{4}-\d\d-\d\d/.test(attrs.content || '')
        )
          published = attrs.content.slice(0, 10)
      }
    },
    ontext(text) {
      if (!skip) append(text.replace(/\s+/g, ' '))
    },
    onclosetag(tag) {
      if (ignored.has(tag)) {
        skip = Math.max(0, skip - 1)
        return
      }
      if (skip) return
      if (tag === 'title') heading = false
      if (tag === 'body') inBody = false
      if (tag === 'main' || tag === 'article') focus = Math.max(0, focus - 1)
      if (blocks.has(tag)) append('\n')
    },
  })
  parser.end(html)
  const text = (main.trim() || body).split('\n').map(compact).filter(Boolean).join('\n')
  if (text.length < 10) throw Error('empty')
  return { title: compact(title).slice(0, 220), url, published, text }
}
