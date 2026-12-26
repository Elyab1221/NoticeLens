import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeLocal } from '../lib/analysis'
import { support } from '../lib/evidence'
import { localDraft, validateTranslation as checkTranslation } from '../lib/bilingual'
import { timelineFor, plannerTimeline } from '../lib/timeline'
import { withPlan } from '../lib/opportunity'
const notice = analyzeLocal(
  [
    {
      text: 'University Admission Notice\nApplications open on 12 January 2028.\nThe application deadline is 23 February 2028.\nApplication deadline: 25 February 2028.\nInterview date to be confirmed.\nExamination on 10 March 2028.\nApplicants must not submit two forms.',
      ocr: false,
    },
  ],
  new File(['test'], 'school.pdf'),
)
test('timeline separates opening, exams, ambiguous dates, competing closing dates and personal deadlines', () => {
  const events = timelineFor(
    withPlan(notice, { personal: [{ id: 'mine', title: 'Call admissions', due: '2028-02-12' }] }),
  )
  assert.deepEqual(
    events.map((e) => e.kind),
    ['opens', 'personal', 'deadline', 'deadline', 'exam', 'interview'],
  )
  assert.equal(events.filter((e) => e.conflict).length, 2)
  assert.equal(events.at(-1)?.iso, undefined)
  assert.ok(events.at(-1)?.review)
  assert.equal(events[1].source, 'personal')
  assert.equal(events[1].fact, undefined)
  assert.equal(
    plannerTimeline(
      [notice],
      [
        {
          id: 'task-1',
          date: '2028-02-14',
          time: '12:00',
          repeat: 'once',
          lead: 0,
          title: 'Read',
          updated: 1,
        },
      ],
      '2028-02-01',
    ).length,
    6,
  )
})
test('support labels use exact source, ambiguity and OCR provenance', () => {
  const f = notice.facts.find((f) => f.kind === 'restriction')!
  assert.equal(support(f, notice), 'direct')
  assert.equal(support({ ...f, page: 2 }, notice), 'missing')
  assert.equal(support({ ...f, uncertain: true }, notice), 'unclear')
  assert.equal(support({ ...f, value: 'Guessed' }, notice), 'partial')
  assert.equal(support(f, { ...notice, pages: [{ ...notice.pages[0], ocr: true }] }), 'partial')
})
test('translation keeps institution names, dates and figures in both directions', () => {
  const en = 'Bale University requires a GPA of 3.5 by 10 May 2027.'
  const am = 'Bale University እስከ 10 May 2027 ድረስ 3.5 አማካይ ውጤት ይጠይቃል።'
  assert.equal(checkTranslation(en, am), am)
  assert.equal(checkTranslation(am, en), en)
  assert.throws(() => checkTranslation(en, am.replace('Bale University', 'ባሌ ዩኒቨርሲቲ')))
  assert.throws(() => checkTranslation(en, am.replace('3.5', '3.7')))
})

test('local bilingual guide requires full sentence support and preserves dates', () => {
  assert.equal(
    localDraft('Students must have a minimum GPA of 3.75.'),
    'የሚያስፈልገው ዝቅተኛ አማካይ ውጤት 3.75 ነው።',
  )
  assert.equal(localDraft('Minimum GPA: 3.5 unless exempt.'), '')
  assert.equal(localDraft('እስከ መጋቢት 15 ቀን 2019 ድረስ ይመዝገቡ።'), 'Register by መጋቢት 15 ቀን 2019.')
})
