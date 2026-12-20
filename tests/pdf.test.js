import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildPDF } from '../src/utils/pdf/build.js'
import { LOOKS } from '../src/utils/pdf/palettes.js'
import { TEMPLATES, papersFor } from '../src/utils/pdf/templates.js'
import { THEME_MAP } from '../src/utils/themeUtils.js'
import { contrast, textOn } from '../src/utils/pdf/sheet.js'
import { getDateRange } from '../src/utils/dateUtils.js'

// The real title font, so measurements match what prints
const font = (n) => readFileSync(new URL(`../public/fonts/${n}`, import.meta.url)).toString('base64')
const files = [['Montserrat-ExtraBold.ttf', 'bold'], ['Montserrat-SemiBold.ttf', 'normal']].map(([n, style]) => [n, style, font(n)])
const loadFonts = async (doc) => { files.forEach(([n, style, data]) => { doc.addFileToVFS(n, data); doc.addFont(n, 'Montserrat', style) }); return true }

const categories = [
  { id: 'no-school', name: 'No School', color: '#C0392B', visible: true },
  { id: 'early-dismissal', name: 'Early Dismissal', color: '#D68910', visible: true },
  { id: 'staff', name: 'Staff / In-Service', color: '#7D3C98', visible: true },
  { id: 'school-event', name: 'School Event', color: '#1A7ABF', visible: true },
]
function school(year, perMonth, extra = {}) {
  const start = parseInt(year, 10)
  const events = {}
  const put = (dk, ev) => { (events[dk] ||= []).push({ id: dk + ev.label, ...ev }) }
  const labels = ['Parent Teacher Conferences', 'Back to School Night 6-8 & Preschool', 'Staff In-Service (No School)', 'First Day of Preschool 9am-12pm', 'Dress Up Day']
  for (let m = 0; m < 11; m++) {
    const d = new Date(start, 7 + m, 1)
    for (let i = 0; i < perMonth; i++) {
      const day = 1 + ((i * 5 + m) % 28)
      put(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`, {
        label: `${labels[i % 5]}${i > 4 ? ` ${i}` : ''}`, category: categories[i % 4].id,
        ...(i % 3 === 0 && { time: '12:00', section: 'Kodesh Only', gradeRange: 'Y-8' }),
      })
    }
  }
  getDateRange(`${start + 1}-04-15`, `${start + 1}-05-02`).forEach(dk => put(dk, { label: 'Pesach Break', category: 'no-school' }))
  return {
    events, categories,
    schoolInfo: {
      name: 'Yeshiva Example of Los Angeles', address: '123 Example St., Los Angeles, CA 90036', phone: '555-0100', website: 'www.example.org',
      schoolHours: { rows: [['Preschool', '8:15 AM – 3:30 PM'], ['Yesod – 4th', '8:15 AM – 3:45 PM'], ['5th – 8th', '8:15 AM – 4:30 PM'], ['Friday', '8:15 AM – 1:00 PM'], ['Sunday', '9:00 AM – 12:00 PM']].map(([label, time]) => ({ label, time, note: '' })) },
    },
    settings: { academicYear: year, hebrewYear: '5787', shabbatLabel: 'Shabbos', theme: 'navy-gold', ...extra },
  }
}
const check = async (state, opts, name) => {
  const { report } = await buildPDF(state, { loadFonts, ...opts })
  assert.deepEqual(report.problems, [], name)
  return report
}
const everyTemplate = async (state, name) => {
  for (const t of TEMPLATES) for (const paper of papersFor(t)) await check(state, { templateId: t.id, paper }, `${name}: ${t.id} on ${paper}`)
}

test('every template fits an ordinary calendar, on every paper size', () => everyTemplate(school('2026-2027', 4), 'ordinary'))
test('every template fits in every color style', async () => {
  for (const { id: look } of LOOKS) for (const t of TEMPLATES) await check(school('2026-2027', 4), { templateId: t.id, look }, `${t.id} in ${look}`)
})
test('days off are listed together, whatever type they were entered as', async () => {
  const s = school('2026-2027', 0)
  s.events = { '2026-11-16': [{ id: 'a', label: 'Staff In-Service (No School)', category: 'staff' }] }
  const { doc } = await buildPDF(s, { templateId: 'by-type' })
  const count = (words) => doc.internal.pages.flat().join('\n').split(`(${words}) Tj`).length - 1
  assert.equal(count('No School'), 2)             // colour key and heading
  assert.equal(count('Staff / In-Service'), 1)    // colour key only
})
test('a nearly empty calendar works', () => everyTemplate(school('2027-2028', 0), 'empty'))
test('a very busy calendar adds pages instead of dropping events', () => everyTemplate(school('2026-2027', 14), 'busy'))
test('every school year from 2026 to 2036 fits', async () => {
  for (let y = 2026; y <= 2036; y++) await everyTemplate(school(`${y}-${y + 1}`, 4), String(y))
})
test('works without the title font, a logo, hours or contact details', async () => {
  const s = school('2026-2027', 4)
  for (const t of TEMPLATES) {
    const { report } = await buildPDF({ ...s, schoolInfo: { name: 'A' } }, { templateId: t.id })
    assert.deepEqual(report.problems, [], t.id)
  }
})
test('one month at a time prints only that month', async () => {
  const r = await check(school('2026-2027', 4), { templateId: 'portrait-monthly', monthIndex: 3 }, 'single month')
  assert.equal(r.pages, 1)
})
test('event text on Letter paper stays readable', async () => {
  for (const t of TEMPLATES.filter(t => papersFor(t).includes('letter'))) {
    const r = await check(school('2026-2027', 4), { templateId: t.id }, t.id)
    assert.ok(r.eventText >= 7.5, `${t.id} is ${r.eventText}pt`)
  }
})
test('the check notices events it cannot print', async () => {
  const s = school('2026-2027', 1)
  s.events['2027-07-04'] = [{ id: 'x', label: 'Summer', category: 'no-school' }]
  s.events['2026-10-20'] = [{ id: 'y', label: 'שבת', category: 'school-event' }]
  const { report } = await buildPDF(s, { templateId: 'classic', loadFonts })
  assert.equal(report.warnings.length, 2)
})
test('a word too wide for its space is reported, not hidden', async () => {
  const s = school('2026-2027', 1)
  s.events['2026-10-20'] = [{ id: 'x', label: 'W'.repeat(60), category: 'no-school' }]
  const { report } = await buildPDF(s, { templateId: 'portrait-monthly', loadFonts })
  assert.ok(report.problems.length > 0)
})
test('every color theme keeps readable words on colored backgrounds', async () => {
  for (const id of Object.keys(THEME_MAP)) await check(school('2026-2027', 4, { theme: id }), { templateId: 'classic' }, id)
  for (const c of ['#C0392B', '#D68910', '#C7960A', '#148F77', '#ffffff', '#000000']) assert.ok(contrast(textOn(c), c) >= 3.6, c)
})
