// Hebrew ⇄ civil date conversion, calculated with the standard fixed-calendar
// rules (molad + dechiyos). Works for any year — there are no tables to update.
// Day numbers are whole days since 1970-01-01, so time zones never matter.

const DAY_MS = 86400000

const keyToDay = (dateKey) => Math.round(Date.parse(dateKey + 'T00:00:00Z') / DAY_MS)
const dayToKey = (day) => new Date(day * DAY_MS).toISOString().slice(0, 10)

export const addDays = (dateKey, n) => dayToKey(keyToDay(dateKey) + n)
/** 0 = Sunday … 6 = Shabbos */
export const weekday = (dateKey) => new Date(dateKey + 'T00:00:00Z').getUTCDay()

export const isHebrewLeapYear = (hy) => (7 * hy + 1) % 19 < 7

function elapsedDays(hy) {
  const months = Math.floor((235 * hy - 234) / 19)
  const parts = 12084 + 13753 * months
  const day = months * 29 + Math.floor(parts / 25920)
  return (3 * (day + 1)) % 7 < 3 ? day + 1 : day
}

function newYearOffset(hy) {
  const prev = elapsedDays(hy - 1)
  const cur = elapsedDays(hy)
  const next = elapsedDays(hy + 1)
  if (next - cur === 356) return cur + 2
  if (cur - prev === 382) return cur + 1
  return cur
}

// Anchor: 1 Tishrei 5787 = Shabbos, September 12, 2026
const EPOCH = keyToDay('2026-09-12') - newYearOffset(5787)
const roshHashana = (hy) => EPOCH + newYearOffset(hy)

/** Months of a Hebrew year in order from Tishrei, with their lengths. */
export function hebrewMonths(hy) {
  const yearLen = roshHashana(hy + 1) - roshHashana(hy)
  const adar = isHebrewLeapYear(hy) ? [['Adar I', 30], ['Adar II', 29]] : [['Adar', 29]]
  return [
    ['Tishrei', 30],
    ['Cheshvan', yearLen % 10 === 5 ? 30 : 29],
    ['Kislev', yearLen % 10 === 3 ? 29 : 30],
    ['Tevet', 29], ['Shvat', 30], ...adar,
    ['Nissan', 30], ['Iyar', 29], ['Sivan', 30],
    ['Tammuz', 29], ['Av', 30], ['Elul', 29],
  ].map(([name, length]) => ({ name, length }))
}

/** "2026-09-12" → { year: 5787, month: 'Tishrei', day: 1 } */
export function toHebrewDate(dateKey) {
  const day = keyToDay(dateKey)
  let year = Number(dateKey.slice(0, 4)) + 3761
  while (roshHashana(year) > day) year--
  let left = day - roshHashana(year)
  for (const { name, length } of hebrewMonths(year)) {
    if (left < length) return { year, month: name, day: left + 1 }
    left -= length
  }
  throw new Error(`Could not convert ${dateKey}`)
}

/**
 * (5787, 'Tishrei', 1) → "2026-09-12".
 * 'Adar' in a leap year means Adar II, where Purim is celebrated.
 */
export function fromHebrewDate(year, month, day) {
  const name = month === 'Adar' && isHebrewLeapYear(year) ? 'Adar II' : month
  let offset = roshHashana(year)
  for (const m of hebrewMonths(year)) {
    if (m.name === name) return dayToKey(offset + day - 1)
    offset += m.length
  }
  throw new Error(`No month ${month} in ${year}`)
}

/** "2026-2027" → 5787 (the Hebrew year that begins that fall) */
export function hebrewYearFor(academicYear) {
  return (parseInt(academicYear, 10) || 2026) + 3761
}
