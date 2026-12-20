import { toHebrewDate } from '../utils/hebrewDate.js'

// Ashkenaz spelling variants for Hebrew month names
const ASHKENAZ_MONTH_MAP = {
  'Tevet': 'Teves',
}

/**
 * Hebrew months that overlap a civil month, e.g. "Elul–Tishrei".
 * @param {number} month 0-based civil month
 */
export function getHebrewMonthLabel(year, month, shabbatLabel) {
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}`
  const lastDay = new Date(year, month + 1, 0).getDate()
  const spell = (name) => (shabbatLabel === 'Shabbos' && ASHKENAZ_MONTH_MAP[name]) || name
  const first = spell(toHebrewDate(`${prefix}-01`).month)
  const last = spell(toHebrewDate(`${prefix}-${lastDay}`).month)
  return first === last ? first : `${first}–${last}`
}
