import type { Notice } from './types'
const lines = [
  'Rift Valley Scholars Foundation',
  'Undergraduate Scholarship 2027',
  'The foundation invites applications for its annual undergraduate scholarship. The award covers tuition for one academic year.',
  'Applicants must be Ethiopian students enrolled in a full-time undergraduate program with a minimum GPA of 3.5.',
  'Submit an academic transcript and one letter of recommendation.',
  'Applications must reach the student affairs office by 15 March 2027.',
  'A personal statement is optional.',
]
const summary =
  'The foundation offers one year of tuition support to eligible Ethiopian undergraduates.'
const explanation =
  'Check your enrollment and GPA first. If you qualify, take your transcript and a recommendation letter to the student affairs office by 15 March 2027.'
export const example: Notice = {
  id: 'example',
  title: lines[1],
  category: 'Scholarship',
  created: 0,
  language: 'en',
  pages: [{ text: lines.join('\n\n'), ocr: false }],
  checked: [],
  summary,
  explanation,
  facts: [
    { kind: 'date', page: 1, value: '15 March 2027', quote: lines[5], iso: '2027-03-15' },
    {
      kind: 'eligibility',
      page: 1,
      value:
        'Ethiopian students enrolled in a full-time undergraduate program with a minimum GPA of 3.5',
      quote: lines[3],
    },
    {
      kind: 'document',
      page: 1,
      value: 'an academic transcript and one letter of recommendation',
      quote: lines[4],
    },
    { kind: 'instruction', page: 1, value: lines[5], quote: lines[5] },
    { kind: 'document', page: 1, value: 'A personal statement', quote: lines[6], optional: true },
    {
      kind: 'purpose',
      page: 1,
      value: 'The award covers tuition for one academic year.',
      quote: lines[2],
    },
    {
      kind: 'term',
      page: 1,
      value: 'GPA',
      quote: lines[3],
      note: 'Grade point average, a measure of your overall academic performance.',
    },
  ],
  translations: [
    {
      target: 'am',
      original: summary,
      translated: 'ፋውንዴሽኑ ብቁ ለሆኑ የኢትዮጵያ የመጀመሪያ ዲግሪ ተማሪዎች የአንድ ዓመት የትምህርት ክፍያ ድጋፍ ይሰጣል።',
    },
    {
      target: 'am',
      original: explanation,
      translated:
        'በመጀመሪያ የምዝገባ ሁኔታዎንና አማካይ ውጤትዎን ያረጋግጡ። መስፈርቶቹን ካሟሉ የውጤት መግለጫዎንና አንድ የምስክር ደብዳቤ እስከ 15 ማርች 2027 እ.ኤ.አ. ድረስ ለተማሪዎች ጉዳይ ቢሮ ያቅርቡ።',
    },
    {
      target: 'am',
      original: lines.join('\n\n'),
      page: 1,
      translated:
        'Rift Valley Scholars Foundation\n\nየ2027 የመጀመሪያ ዲግሪ ትምህርት ዕድል\n\nፋውንዴሽኑ ለዓመታዊው የመጀመሪያ ዲግሪ የትምህርት ዕድል ማመልከቻዎችን ይቀበላል። ዕድሉ የአንድ የትምህርት ዘመን የትምህርት ክፍያን ይሸፍናል።\n\nአመልካቾች የሙሉ ጊዜ የመጀመሪያ ዲግሪ ተማሪ የሆኑ ኢትዮጵያውያን እና ቢያንስ 3.5 አማካይ ውጤት ያላቸው መሆን አለባቸው።\n\nየውጤት መግለጫና አንድ የምስክር ደብዳቤ ያቅርቡ።\n\nማመልከቻዎች እስከ 15 ማርች 2027 እ.ኤ.አ. ድረስ ለተማሪዎች ጉዳይ ቢሮ መድረስ አለባቸው።\n\nየግል መግለጫ ማቅረብ በፍላጎት ነው።',
    },
  ],
}
