// The Jewish-calendar side of one day, following the school's own settings.
import { getHolidayMap, getRoshChodeshMap } from '../data/hebrewCalendar.js'
import { toHebrewDate } from './hebrewDate.js'

export function dayInfo(dateKey, settings) {
  const ashkenaz = settings.shabbatLabel === 'Shabbos'
  const spell = (name) => (ashkenaz && name === 'Tevet' ? 'Teves' : name)
  const rc = getRoshChodeshMap(settings.academicYear)[dateKey]
  const h = getHolidayMap(settings.academicYear)[dateKey]
  const holiday = h && (settings.hebrewHolidayToggles || {})[h.group] !== false
    ? { name: ashkenaz ? h.ashkenaz : h.sephardi, icon: (settings.hebrewHolidayIcons || {})[h.group] || h.icon }
    : null
  const hebrew = toHebrewDate(dateKey)
  return { roshChodesh: rc ? `Rosh Chodesh ${spell(rc)}` : '', holiday, hebrewDate: `${hebrew.day} ${spell(hebrew.month)}` }
}
