import { z } from 'zod'
import type { Notice } from './types'
import { WebSource } from './research'

// Only reviewed, fixed provider URLs. No search text or notice identifiers leave
// the browser. A keyword match is a suggestion to read a page, never evidence.
export const publicPages = [
  {
    id: 'gondar',
    label: 'University of Gondar · Mastercard Foundation',
    url: 'https://mastercardfdn.org/en/what-we-do/our-programs/mastercard-foundation-scholars-program/where-to-apply/university-of-gondar/',
    match: /university of gondar|gondar university|ጎንደር ዩኒቨርሲቲ/i,
    title: /university of gondar/i,
  },
  {
    id: 'east-hararghe',
    label: 'East Hararghe University · Scholarships',
    url: 'https://ehu.edu.et/home/scholarships/',
    match: /east hararghe university|ምሥራቅ ሐረርጌ ዩኒቨርሲቲ|ምስራቅ ሀረርጌ ዩኒቨርሲቲ/i,
    title: /scholarships.*east hararghe university/i,
  },
  {
    id: 'attc-2026',
    label: 'MfM-ATTC · Full scholarship 2026',
    url: 'https://mfmattc.edu.et/full-scholarship-opportunity-2026-mfm-attc/',
    match: /MfM[- ]?ATTC|Agro[- ]Technical and Technology College/i,
    title: /scholarship.*2026.*mfm-attc/i,
  },
  {
    id: 'ashinaga',
    label: 'Ashinaga Africa Initiative',
    url: 'https://www.ashinaga.org/en/our-work/ashinaga-africa-initiative/',
    match: /Ashinaga Africa Initiative|አሺናጋ/i,
    title: /ashinaga africa initiative/i,
  },
  {
    id: 'erasmus',
    label: 'Erasmus Mundus Joint Masters',
    url: 'https://erasmus-plus.ec.europa.eu/opportunities/individuals/students/erasmus-mundus-joint-masters',
    match: /Erasmus Mundus|ኢራስመስ ሙንዱስ/i,
    title: /erasmus mundus joint masters/i,
  },
] as const

export function suggestPage(n: Notice) {
  const text = [n.title, ...n.pages.map((p) => p.text)].join('\n')
  const candidates = publicPages.filter((p) => p.match.test(text))
  return candidates.length === 1 ? candidates[0] : undefined
}

export function publicPage(id: string) {
  return publicPages.find((p) => p.id === id)
}

export const PublicResult = WebSource.pick({ title: true, published: true, url: true })
  .extend({
    passages: z.array(z.string().trim().min(10).max(650)).min(1).max(7),
    retrieved: z.number().int().positive(),
  })
  .strict()
export type PublicResult = z.infer<typeof PublicResult>
