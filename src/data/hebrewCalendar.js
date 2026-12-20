// Rosh Chodesh, holiday badges and holiday suggestions for ANY academic year.
// Everything is calculated from Hebrew dates — there are no yearly tables to maintain.
import { addDays, fromHebrewDate, hebrewYearFor, toHebrewDate, weekday } from '../utils/hebrewDate.js'
import { getAcademicMonths } from '../utils/academicMonths.js'

// ── Hebrew Holiday Icon Badges ────────────────────────────────────────────
// Groups used for per-toggle settings. Names have Ashkenaz/Sephardi variants.
// shabbatLabel === 'Shabbos' → use ashkenaz; 'Shabbat' → use sephardi.
export const HEBREW_HOLIDAY_GROUPS = [
  { id: 'rosh-hashana',   ashkenaz: 'Rosh Hashana',   sephardi: 'Rosh Hashana',   icon: '🍎' },
  { id: 'yom-kippur',     ashkenaz: 'Yom Kippur',     sephardi: 'Yom Kippur',     icon: '📿' },
  { id: 'sukkos',         ashkenaz: 'Sukkos',         sephardi: 'Sukkot',         icon: '🌿' },
  { id: 'chanuka',        ashkenaz: 'Chanukah',       sephardi: 'Chanukah',       icon: '🕎' },
  { id: 'purim',          ashkenaz: 'Purim',          sephardi: 'Purim',          icon: '🎭' },
  { id: 'pesach',         ashkenaz: 'Pesach',         sephardi: 'Pesach',         icon: '🍷' },
  { id: 'shavuos',        ashkenaz: 'Shavuos',        sephardi: 'Shavuot',        icon: '📜' },
  { id: 'minor-fasts',    ashkenaz: 'Fast Day',       sephardi: 'Fast Day',       icon: '⏰' },
  { id: 'tu-bshvat',      ashkenaz: "Tu B'Shvat",     sephardi: "Tu B'Shvat",     icon: '🌳' },
  { id: 'yom-hazikaron',  ashkenaz: 'Yom HaZikaron',  sephardi: 'Yom HaZikaron',  icon: '🕯️' },
  { id: 'yom-haatzmaut',  ashkenaz: 'Yom HaAtzmaut',  sephardi: 'Yom HaAtzmaut',  icon: '🇮🇱' },
  { id: 'lag-baomer',     ashkenaz: "Lag B'Omer",     sephardi: "Lag B'Omer",     icon: '🔥' },
]

// ── Helpers ───────────────────────────────────────────────────────────────
function memoByYear(build) {
  const cache = new Map()
  return (academicYear) => {
    const start = parseInt(academicYear, 10) || 2026
    if (!cache.has(start)) cache.set(start, build(`${start}-${start + 1}`))
    return cache.get(start)
  }
}

/** First and last date shown for an academic year (Aug 1 – Jun 30). */
function yearBounds(academicYear) {
  const months = getAcademicMonths(academicYear)
  const key = ({ year, month }) => `${year}-${String(month + 1).padStart(2, '0')}`
  return [`${key(months[0])}-01`, `${key(months[months.length - 1])}-30`]
}

/** A fast that falls on Shabbos moves to Sunday. */
export const pushedOffShabbos = (dk) => (weekday(dk) === 6 ? addDays(dk, 1) : dk)

/** Taanis Esther falls on Shabbos → observed the Thursday before. */
export function getTaanisEsther(hy) {
  const dk = fromHebrewDate(hy, 'Adar', 13)
  return weekday(dk) === 6 ? addDays(dk, -2) : dk
}

/** Yom HaAtzmaut is moved so that neither it nor Yom HaZikaron touches Shabbos. */
export function getYomHaatzmaut(hy) {
  const dk = fromHebrewDate(hy, 'Iyar', 5)
  return addDays(dk, { 5: -1, 6: -2, 1: 1 }[weekday(dk)] ?? 0)
}

/** Keep only entries inside the academic year shown on the calendar. */
function inRange(academicYear, entries) {
  const [from, to] = yearBounds(academicYear)
  return entries.filter(([dk]) => dk >= from && dk <= to)
}

// ── Rosh Chodesh ──────────────────────────────────────────────────────────
/** dateKey → Hebrew month name being welcomed. Rosh Hashana is not included. */
export const getRoshChodeshMap = memoByYear((academicYear) => {
  const [from, to] = yearBounds(academicYear)
  const map = {}
  for (let dk = from; dk <= to; dk = addDays(dk, 1)) {
    const h = toHebrewDate(dk)
    if (h.day !== 1 && h.day !== 30) continue
    const month = h.day === 1 ? h.month : toHebrewDate(addDays(dk, 1)).month
    if (month !== 'Tishrei') map[dk] = month
  }
  return map
})

// ── Holiday badges ────────────────────────────────────────────────────────
/** dateKey → { group, ashkenaz, sephardi, icon } */
export const getHolidayMap = memoByYear((academicYear) => {
  const hy = hebrewYearFor(academicYear)
  const at = (month, day, year = hy) => fromHebrewDate(year, month, day)
  const icons = Object.fromEntries(HEBREW_HOLIDAY_GROUPS.map(g => [g.id, g.icon]))
  const entries = []
  const add = (dk, group, ashkenaz, sephardi = ashkenaz, icon = icons[group]) =>
    entries.push([dk, { group, ashkenaz, sephardi, icon }])
  const run = (month, from, to, ...rest) => {
    for (let d = from; d <= to; d++) add(at(month, d), ...rest)
  }

  add(pushedOffShabbos(at('Av', 9, hy - 1)), 'minor-fasts', "Tisha B'Av")
  run('Tishrei', 1, 2, 'rosh-hashana', 'Rosh Hashana')
  add(pushedOffShabbos(at('Tishrei', 3)), 'minor-fasts', 'Tzom Gedalya', 'Tzom Gedalyah')
  add(at('Tishrei', 10), 'yom-kippur', 'Yom Kippur')
  run('Tishrei', 15, 16, 'sukkos', 'Sukkos', 'Sukkot')
  run('Tishrei', 17, 20, 'sukkos', 'Chol HaMoed')
  add(at('Tishrei', 21), 'sukkos', 'Hoshana Raba')
  add(at('Tishrei', 22), 'sukkos', 'Shmini Atzeres', 'Shemini Atzeret', '📜')
  add(at('Tishrei', 23), 'sukkos', 'Simchas Torah', 'Simchat Torah', '📜')
  for (let i = 0; i < 8; i++) add(addDays(at('Kislev', 25), i), 'chanuka', 'Chanukah')
  add(at('Tevet', 10), 'minor-fasts', "Asara B'Teves", "Asara B'Tevet")
  add(at('Shvat', 15), 'tu-bshvat', "Tu B'Shvat")
  add(getTaanisEsther(hy), 'minor-fasts', 'Taanis Esther', "Ta'anit Esther")
  add(at('Adar', 14), 'purim', 'Purim')
  add(at('Adar', 15), 'purim', 'Shushan Purim')
  run('Nissan', 15, 16, 'pesach', 'Pesach')
  run('Nissan', 17, 20, 'pesach', 'Chol HaMoed')
  run('Nissan', 21, 22, 'pesach', 'Pesach')
  add(addDays(getYomHaatzmaut(hy), -1), 'yom-hazikaron', 'Yom HaZikaron')
  add(getYomHaatzmaut(hy), 'yom-haatzmaut', 'Yom HaAtzmaut')
  add(at('Iyar', 18), 'lag-baomer', "Lag B'Omer")
  add(at('Sivan', 5), 'minor-fasts', 'Erev Shavuos', 'Erev Shavuot')
  run('Sivan', 6, 7, 'shavuos', 'Shavuos', 'Shavuot')
  add(pushedOffShabbos(at('Tammuz', 17)), 'minor-fasts', "17 B'Tammuz")

  return Object.fromEntries(inRange(academicYear, entries))
})

// ── Holiday suggestions (Holiday Suggestions panel) ───────────────────────
const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th']

const buildSuggestions = memoByYear((academicYear) => {
  const hy = hebrewYearFor(academicYear)
  const at = (month, day, year = hy) => fromHebrewDate(year, month, day)
  const entries = []
  const add = (id, date, category, ashkenaz, sephardi = ashkenaz) =>
    entries.push([date, { id: `hs-${hy}-${id}`, category, ashkenaz, sephardi }])

  add('9av', pushedOffShabbos(at('Av', 9, hy - 1)), 'no-school', "Tisha B'Av")
  add('rh-erev', at('Elul', 29, hy - 1), 'no-school', 'Erev Rosh Hashana')
  add('rh1', at('Tishrei', 1), 'no-school', 'Rosh Hashana')
  add('rh2', at('Tishrei', 2), 'no-school', 'Rosh Hashana')
  add('tzom', pushedOffShabbos(at('Tishrei', 3)), 'early-dismissal', 'Tzom Gedalya')
  add('yk-erev', at('Tishrei', 9), 'no-school', 'Erev Yom Kippur')
  add('yk', at('Tishrei', 10), 'no-school', 'Yom Kippur')
  add('suk1', at('Tishrei', 15), 'no-school', 'Sukkos (1st Day)', 'Sukkot (1st Day)')
  add('suk2', at('Tishrei', 16), 'no-school', 'Sukkos (2nd Day)', 'Sukkot (2nd Day)')
  add('hoshana', at('Tishrei', 21), 'no-school', 'Hoshana Raba')
  add('shmini', at('Tishrei', 22), 'no-school', 'Shmini Atzeres', 'Shemini Atzeret')
  add('simcha', at('Tishrei', 23), 'no-school', 'Simchas Torah', 'Simchat Torah')
  ORDINALS.forEach((n, i) => add(`chan${i + 1}`, addDays(at('Kislev', 25), i), 'chanukah', `Chanukah (${n} Day)`))
  add('asara', at('Tevet', 10), 'early-dismissal', "Asara B'Teves", "Asara B'Tevet")
  add('tubshvat', at('Shvat', 15), 'school-event', "Tu B'Shvat")
  add('taanis', getTaanisEsther(hy), 'early-dismissal', 'Taanis Esther', "Ta'anit Esther")
  add('purim', at('Adar', 14), 'no-school', 'Purim')
  add('shushan', at('Adar', 15), 'no-school', 'Shushan Purim')
  add('pesach-erev', at('Nissan', 14), 'no-school', 'Erev Pesach')
  add('pesach1', at('Nissan', 15), 'no-school', 'Pesach (1st Day)')
  add('pesach2', at('Nissan', 16), 'no-school', 'Pesach (2nd Day)')
  add('pesach7', at('Nissan', 21), 'no-school', 'Pesach (7th Day)')
  add('pesach8', at('Nissan', 22), 'no-school', 'Pesach (8th Day)')
  add('yomhazik', addDays(getYomHaatzmaut(hy), -1), 'school-event', 'Yom HaZikaron')
  add('yomhaatz', getYomHaatzmaut(hy), 'school-event', 'Yom HaAtzmaut')
  add('lag', at('Iyar', 18), 'school-event', "Lag B'Omer")
  add('shavuos-erev', at('Sivan', 5), 'early-dismissal', 'Erev Shavuos', 'Erev Shavuot')
  add('shavuos1', at('Sivan', 6), 'no-school', 'Shavuos (1st Day)', 'Shavuot (1st Day)')
  add('shavuos2', at('Sivan', 7), 'no-school', 'Shavuos (2nd Day)', 'Shavuot (2nd Day)')
  add('17tammuz', pushedOffShabbos(at('Tammuz', 17)), 'early-dismissal', "17 B'Tammuz")

  return inRange(academicYear, entries).map(([date, h]) => ({ ...h, date }))
})

/** Holiday suggestions for the academic year, labelled in the chosen pronunciation. */
export function getHolidaySuggestions(academicYear, shabbatLabel) {
  const isAshkenaz = shabbatLabel === 'Shabbos'
  return buildSuggestions(academicYear).map(h => {
    const { day, month, year } = toHebrewDate(h.date)
    return {
      ...h,
      label: isAshkenaz ? h.ashkenaz : h.sephardi,
      hebrewDate: `${day} ${month === 'Tevet' && isAshkenaz ? 'Teves' : month} ${year}`,
    }
  })
}

/** Hebrew day of the month for a civil date key. */
export function getHebrewDayNumber(dateKey) {
  return toHebrewDate(dateKey).day
}
