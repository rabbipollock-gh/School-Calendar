import { formatDateKey } from './dateUtils.js'

/**
 * Classify one weekday.
 * 'staff' = the only thing on the calendar that day is a staff / in-service
 * event, so students are not in school. A staff event alongside anything else
 * (e.g. an early dismissal) still counts as a student day.
 */
export function classifySchoolDay(dayEvents) {
  const evs = (dayEvents || []).filter(e => e.category !== 'rosh-chodesh')
  if (evs.some(e => e.category === 'no-school')) return 'off'
  if (evs.length > 0 && evs.every(e => e.category === 'staff')) return 'staff'
  return 'student'
}

/**
 * Count Mon–Fri days between two dates (inclusive).
 * Returns null when either date is missing or invalid.
 * `numbers` maps dateKey → 1-based student day number.
 */
export function countSchoolDays(firstDay, lastDay, events) {
  if (!firstDay || !lastDay) return null
  const cur = new Date(firstDay + 'T00:00:00')
  const end = new Date(lastDay + 'T00:00:00')
  if (isNaN(cur) || isNaN(end) || end < cur) return null

  const result = { weekdays: 0, off: 0, staff: 0, student: 0, numbers: {} }
  while (cur <= end) {
    const dow = cur.getDay()
    if (dow !== 0 && dow !== 6) {
      const dk = formatDateKey(cur)
      const kind = classifySchoolDay(events?.[dk])
      result.weekdays++
      result[kind]++
      if (kind === 'student') result.numbers[dk] = result.student
    }
    cur.setDate(cur.getDate() + 1)
  }
  return result
}
