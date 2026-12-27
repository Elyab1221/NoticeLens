import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeLocal } from '../lib/analysis'
import { criteriaFor, compare } from '../lib/eligibility'
import { localDraft, validateTranslation } from '../lib/bilingual'
import { readingGuide } from '../lib/reading-guide'
import { roadmap } from '../lib/opportunity'
import { deadlineConflict, timelineFor } from '../lib/timeline'
import { deadlinesFor } from '../lib/reminders'

const read = (value: string) =>
  analyzeLocal([{ text: value, ocr: false }], new File(['pdf'], 'notice.pdf'))
test('Amharic grade, citizenship, GPA and study level use stated criteria', () => {
  const n = read(
    'የትምህርት ዕድል ማስታወቂያ\nአመልካቾች የኢትዮጵያ ዜጎች መሆን አለባቸው።\nአመልካቾች የ12ኛ ክፍል ተማሪዎች መሆን አለባቸው።\nአመልካቾች ቢያንስ 3.5 አማካይ ውጤት ሊኖራቸው ይገባል።',
  )
  const list = criteriaFor(n)
  assert.deepEqual(
    list.map((c) => c.field),
    ['statement', 'grade', 'gpa'],
  )
  assert.equal(compare(list[0], 'yes'), 'meets')
  assert.equal(compare(list[1], '12'), 'meets')
  assert.equal(compare(list[1], '11'), 'fails')
  assert.equal(compare(list[2], '3.45'), 'unknown')
  assert.equal(compare(list[2], '3.5'), 'unknown')
  assert.equal(compare(list[2], '3.45|4.0'), 'fails')
  assert.equal(compare(list[2], '3.5|4.0'), 'meets')
  assert.equal(compare(list[2], '92'), 'unknown')
  assert.equal(
    compare(criteriaFor(read('አመልካቾች የመጀመሪያ ዲግሪ ተማሪዎች መሆን አለባቸው።'))[0], 'undergraduate'),
    'meets',
  )
  assert.equal(
    localDraft(list.map((c) => c.fact.quote).join('\n')),
    'Applicants must be Ethiopian citizens.\nApplicants must be Grade 12 students.\nApplicants must have a minimum GPA of 3.5.',
  )
})
test('reading guide shows only anchored supported points with no invented submission step', () => {
  const n = read(
    'Students must have a minimum GPA of 3.5.\nSubmit your transcript.\nThe application deadline is 21 June 2028.',
  )
  const en = readingGuide(n, 'en', false),
    am = readingGuide(n, 'am', false)
  assert.equal(en[0].text, 'Your GPA must be at least 3.5.')
  assert.match(am[1].text, /ውጤት/)
  assert.equal(am.length, 3)
  assert.ok(am.every((x) => n.pages[x.fact.page - 1].text.includes(x.fact.quote)))
  assert.ok(am[2].text.includes('21 June 2028'))
  assert.equal(readingGuide(n, 'en', true).length, 2)
  assert.equal(roadmap(n).length, 2)
  const ocr = { ...n, pages: n.pages.map((p) => ({ ...p, ocr: true })) }
  assert.equal(readingGuide(ocr, 'am', false).length, 0)
  const missing = { ...n, pages: [{ text: 'New page', ocr: false }] }
  assert.equal(roadmap(missing).length, 0)
  assert.equal(deadlinesFor([missing], '2027-01-01').length, 0)
  assert.deepEqual(
    readingGuide(read('Minimum GPA: 3.5, except for returning applicants.'), 'en', false),
    [],
  )
})
test('reading a calendar in Amharic preserves its era and never schedules an assumed date', () => {
  const original = 'እስከ መጋቢት 15 ቀን 2019 ዓ.ም ድረስ ይመዝገቡ።'
  const draft = localDraft(original)
  assert.equal(draft, 'Register by መጋቢት 15 ቀን 2019 ዓ.ም.')
  assert.equal(validateTranslation(original, draft), draft)
  assert.throws(() => validateTranslation(original, draft.replace('ዓ.ም', '')))
  assert.ok(!timelineFor(read(original))[0].iso)
  const marked = read('የማመልከቻ ቀነ ገደቡ 2028-02-23 ነው።')
  assert.match(readingGuide(marked, 'en', false)[0].text, /2028-02-23/)
  assert.equal(timelineFor(marked)[0].kind, 'deadline')
  assert.equal(deadlinesFor([marked], '2027-01-01').length, 1)
})
test('prohibitions and old deadlines never become application steps or confirmed upcoming dates', () => {
  const n = read(
    'Passports are not accepted.\nApplicants must not submit two forms.\nThe previous deadline was 14 March 2028.',
  )
  assert.deepEqual(roadmap(n), [])
  assert.ok(timelineFor(n)[0].review)
  assert.deepEqual(deadlinesFor([n], '2026-01-01'), [])
  const clear = read('Submit your forms by 15 March 2028.')
  assert.equal(deadlineConflict(clear), false)
  assert.equal(
    deadlineConflict({
      ...clear,
      research: [
        {
          id: 'web',
          title: 'Update',
          added: 1,
          published: '',
          origin: 'excerpt',
          type: 'unsure',
          text: 'Deadline: 17 March 2028.',
          url: 'https://example.org',
        },
      ],
    }),
    true,
  )
})

test('institution headings are preserved and completion is distinct from current enrollment', () => {
  const source =
    'University of Gondar\nApplicants must have completed Grade 12.\nApplications close on 21 June 2028.'
  const translated = localDraft(source)
  assert.equal(
    translated,
    'University of Gondar\nአመልካቾች 12ኛ ክፍልን ያጠናቀቁ መሆን አለባቸው።\nማመልከቻ መቀበል በ21 June 2028 ይጠናቀቃል።',
  )
  assert.equal(validateTranslation(source, translated), translated)
  assert.equal(localDraft(translated), source)
  assert.equal(localDraft('University of Gondar'), '')
  assert.throws(() => validateTranslation(source, translated.replace('Gondar', 'Elsewhere')))
  assert.throws(() =>
    validateTranslation(
      'Apply to the University of Gondar by 21 June 2028.',
      'እስከ 21 June 2028 ያመልክቱ።',
    ),
  )
  assert.throws(() => validateTranslation('Deadline 2028-02-14 E.C.', 'ቀነ ገደብ 2028-02-14'))
  assert.equal(criteriaFor(read(translated))[0].field, 'statement')
  assert.equal(criteriaFor(read(translated))[0].review, false)
  assert.equal(localDraft('Interview on 12 March 2028.'), 'ቃለ መጠይቁ በ12 March 2028 ይካሄዳል።')
})
