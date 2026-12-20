import test from 'node:test'
import assert from 'node:assert/strict'
import { addDays, fromHebrewDate, hebrewYearFor, toHebrewDate, weekday } from '../src/utils/hebrewDate.js'
import { getHolidayMap, getHolidaySuggestions, getRoshChodeshMap } from '../src/data/hebrewCalendar.js'
import { getHebrewMonthLabel } from '../src/data/hebrewMonthNames.js'

test('agrees with the built-in Hebrew calendar every day for 30 years', () => {
  const fmt = new Intl.DateTimeFormat('en-u-ca-hebrew', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })
  const rename = { Heshvan: 'Cheshvan', Nisan: 'Nissan', Tamuz: 'Tammuz', Shevat: 'Shvat', Tishri: 'Tishrei', Tevet: 'Tevet' }
  for (let dk = '2020-01-01'; dk < '2050-01-01'; dk = addDays(dk, 1)) {
    const p = Object.fromEntries(fmt.formatToParts(new Date(dk + 'T00:00:00Z')).map(x => [x.type, x.value]))
    const h = toHebrewDate(dk)
    assert.deepEqual(h, { year: +p.year, month: rename[p.month] || p.month, day: +p.day }, dk)
    assert.equal(fromHebrewDate(h.year, h.month, h.day), dk)
  }
})

const on = (year, name) => Object.entries(getHolidayMap(year)).filter(([, h]) => h.ashkenaz === name).map(([dk]) => dk)

test('2026-27 holidays', () => {
  const y = '2026-2027'
  assert.deepEqual(on(y, 'Rosh Hashana'), ['2026-09-12', '2026-09-13'])
  assert.deepEqual(on(y, 'Yom Kippur'), ['2026-09-21'])
  assert.deepEqual(on(y, "Asara B'Teves"), ['2026-12-20'])
  assert.deepEqual(on(y, "Tu B'Shvat"), ['2027-01-23'])
  assert.deepEqual(on(y, 'Purim'), ['2027-03-23'])
  assert.deepEqual(on(y, "Lag B'Omer"), ['2027-05-25'])
  assert.deepEqual(on(y, 'Shavuos'), ['2027-06-11', '2027-06-12'])
})

test('2027-28 holidays', () => {
  const y = '2027-2028'
  assert.equal(hebrewYearFor(y), 5788)
  assert.deepEqual(on(y, 'Sukkos'), ['2027-10-16', '2027-10-17'])
  assert.deepEqual([on(y, 'Chanukah')[0], on(y, 'Chanukah').at(-1), on(y, 'Chanukah').length], ['2027-12-25', '2028-01-01', 8])
  assert.deepEqual(on(y, 'Taanis Esther'), ['2028-03-09']) // moved off Shabbos
  assert.deepEqual(on(y, 'Purim'), ['2028-03-12'])
  assert.deepEqual(on(y, 'Yom HaZikaron'), ['2028-05-01'])
  assert.deepEqual(on(y, 'Yom HaAtzmaut'), ['2028-05-02'])
})

test('fasts never land on Shabbos, in any year', () => {
  for (let y = 2025; y < 2060; y++) {
    for (const [dk, h] of Object.entries(getHolidayMap(`${y}-${y + 1}`))) {
      if (h.group === 'minor-fasts' && h.ashkenaz !== 'Erev Shavuos') assert.notEqual(weekday(dk), 6, `${h.ashkenaz} ${dk}`)
    }
  }
})

test('suggestions match the badges and carry the right Hebrew date', () => {
  const s = getHolidaySuggestions('2027-2028', 'Shabbos')
  const suk = s.find(h => h.label === 'Sukkos (1st Day)')
  assert.equal(suk.date, '2027-10-16')
  assert.equal(suk.hebrewDate, '15 Tishrei 5788')
  assert.ok(getHolidaySuggestions('2027-2028', 'Shabbat').some(h => h.label === 'Sukkot (1st Day)'))
})

test('Rosh Chodesh', () => {
  const map = getRoshChodeshMap('2026-2027')
  const sivan = Object.keys(map).filter(k => map[k] === 'Sivan')
  assert.deepEqual(sivan, ['2027-06-06'])
  assert.equal(map['2026-09-12'], undefined) // Rosh Hashana
})

test('month headers', () => {
  assert.equal(getHebrewMonthLabel(2026, 8, 'Shabbos'), 'Elul–Tishrei')
  assert.equal(getHebrewMonthLabel(2026, 11, 'Shabbos'), 'Kislev–Teves')
  assert.equal(getHebrewMonthLabel(2027, 3, 'Shabbos'), 'Adar II–Nissan')
  assert.equal(getHebrewMonthLabel(2027, 9, 'Shabbos'), 'Elul–Tishrei')
})
