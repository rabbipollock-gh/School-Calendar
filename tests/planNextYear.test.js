import test from 'node:test'
import assert from 'node:assert/strict'
import { planNextYear, rescheduleDates } from '../src/utils/planNextYear.js'
import { addDays } from '../src/utils/hebrewDate.js'

const run = (from, to) => { const out = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(d); return out }
function calendar(entries, settings = {}) {
  const events = {}
  for (const [from, to, category, label] of entries) {
    for (const dk of run(from, to)) (events[dk] ??= []).push({ id: `${dk}${label}`, category, label })
  }
  return { events, settings: { academicYear: '2026-2027', firstDayOfSchool: '2026-08-19', lastDayOfSchool: '2027-06-15', ...settings } }
}
const planOf = (...entries) => planNextYear(calendar(entries)).items
const ends = (i) => [i.dates[0], i.dates.at(-1)]

test('breaks follow the holiday and school resumes after them', () => {
  const [sukkos, resumes] = planOf(['2026-09-23', '2026-10-05', 'no-school', 'Sukkos Break'], ['2026-10-06', '2026-10-06', 'school-event', 'School Resumes'])
  assert.deepEqual(ends(sukkos), ['2027-10-13', '2027-10-25'])
  assert.equal(sukkos.note, '')
  assert.deepEqual(resumes.dates, ['2027-10-26'])
})

test('a break that would end on a Friday runs through the weekend, and is flagged', () => {
  const [pesach, resumes] = planOf(['2027-04-15', '2027-05-02', 'no-school', 'Pesach Break'], ['2027-05-03', '2027-05-03', 'school-event', 'School Resumes'])
  assert.deepEqual(ends(pesach), ['2028-04-04', '2028-04-23'])
  assert.match(pesach.note, /Tuesday instead of a Thursday/)
  assert.deepEqual(resumes.dates, ['2028-04-24'])
})

test('legal holidays follow their own rule', () => {
  const items = planOf(['2026-09-07', '2026-09-07', 'hebrew-only', 'Legal Holiday'], ['2026-11-26', '2026-11-26', 'hebrew-only', 'Legal Holiday Thursday'], ['2027-05-31', '2027-05-31', 'hebrew-only', 'Legal Holiday'])
  assert.deepEqual(items.map(i => i.dates[0]), ['2027-09-06', '2027-11-25', '2028-05-29'])
})

test("New Year's Day on Shabbos moves to Friday and is flagged", () => {
  const [ny] = planOf(['2027-01-01', '2027-01-01', 'hebrew-only', 'Legal Holiday'])
  assert.deepEqual(ny.dates, ['2027-12-31'])
  assert.ok(ny.note)
})

test("Presidents' weekend conferences stay on that weekend", () => {
  const items = planOf(['2027-02-14', '2027-02-14', 'no-school', 'Parent Teacher Conferences'], ['2027-02-15', '2027-02-15', 'staff', 'In-Service'])
  assert.deepEqual(items.map(i => i.dates[0]), ['2028-02-20', '2028-02-21'])
})

test('Purim moving to a Sunday is flagged; dress-up day stays on the Friday before', () => {
  const [dress, purim] = planOf(['2027-03-19', '2027-03-19', 'school-event', 'Dress Up Day'], ['2027-03-23', '2027-03-23', 'no-school', 'Purim'])
  assert.deepEqual([dress.dates[0], purim.dates[0]], ['2028-03-10', '2028-03-12'])
  assert.match(purim.note, /Sunday/)
})

test('a two-day "Yom Kippur" becomes Erev Yom Kippur and Yom Kippur', () => {
  const items = planOf(['2026-09-20', '2026-09-21', 'no-school', 'Yom Kippur'])
  assert.deepEqual(items.map(i => [i.event.label, i.dates[0]]), [['Erev Yom Kippur', '2027-10-10'], ['Yom Kippur', '2027-10-11']])
})

test('staff days stay one item across a weekend and keep skipping it when changed', () => {
  const [staff, ...rest] = planOf(['2026-08-20', '2026-08-21', 'staff', 'In-Service'], ['2026-08-24', '2026-08-25', 'staff', 'In-Service'])
  assert.equal(rest.length, 0)
  assert.deepEqual(staff.dates, ['2027-08-19', '2027-08-20', '2027-08-23', '2027-08-24'])
  assert.deepEqual(rescheduleDates(staff, '2027-08-20', '2027-08-23'), ['2027-08-20', '2027-08-23'])
})

test('works going into and out of a leap year', () => {
  for (const [academicYear, purim, next] of [['2028-2029', '2029-03-01', '2030-03-19'], ['2029-2030', '2030-03-19', '2031-03-09']]) {
    const { items } = planNextYear(calendar([[purim, purim, 'no-school', 'Purim']], { academicYear }))
    assert.deepEqual(items[0].dates, [next])
  }
})
