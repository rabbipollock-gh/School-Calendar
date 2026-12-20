// Turns calendar state into what the PDF templates print: months, entries and school info.
import { getAcademicMonths } from '../academicMonths.js'
import { formatDateKey, formatTime, getDaysInMonth, groupConsecutiveDates, parseDateKey } from '../dateUtils.js'
import { getHebrewMonthLabel } from '../../data/hebrewMonthNames.js'
import { getHolidayMap, getRoshChodeshMap } from '../../data/hebrewCalendar.js'
import { toHebrewDate } from '../hebrewDate.js'
import { cleanText, unprintable } from './sheet.js'

/** "Chanukah 3:45 Dismissal" → "15:45" (hours 1–7 are afternoon at a school). */
function categoryTime(name) {
  const m = (name || '').match(/\b(\d{1,2}):(\d{2})\b/)
  if (!m) return null
  const h = Number(m[1])
  return `${String(h >= 1 && h <= 7 ? h + 12 : h).padStart(2, '0')}:${m[2]}`
}

function timeText(ev, category) {
  if (ev.regularDismissal) return 'regular dismissal'
  const t = ev.time || categoryTime(category?.name)
  if (!t) return ''
  return parseInt(t, 10) < 11 ? `starts ${formatTime(t)}` : `${formatTime(t)} dismissal`
}

/** Section, grades and time, leaving out anything the event's name already says. */
export function detailText(ev, category, label) {
  const said = label.toLowerCase().replace(/(\d)th\b/g, '$1').replace(/–/g, '-')
  return [ev.section, ev.gradeRange].map(cleanText).filter(t => t && !said.includes(t.toLowerCase().replace(/–/g, '-')))
    .concat(timeText(ev, category)).filter(Boolean).join(', ')
}

/** Short times such as "8:15 AM – 3:30 PM" never break across lines. */
const keepTogether = (t) => (t.length <= 20 ? t.replace(/ /g, '\u00A0') : t)

function schoolHours(info) {
  const sh = info?.schoolHours
  if (sh && Array.isArray(sh.rows)) {
    return { rows: sh.rows.map(r => ({ label: cleanText(r.label), time: keepTogether(cleanText(r.time)), note: cleanText(r.note) })), footnote: cleanText(sh.footnote) }
  }
  const rows = (info?.hours || '').split('\n').filter(l => l.trim()).map(l => {
    const i = l.indexOf(':')
    return i > 0 ? { label: cleanText(l.slice(0, i)), time: keepTogether(cleanText(l.slice(i + 1))), note: '' } : { label: cleanText(l), time: '', note: '' }
  })
  return { rows, footnote: '' }
}

/** Dates that stand alone: "Sep 7", "Aug 20–21, 24–25", "Sep 23 – Oct 5". */
function longDates(groups) {
  let month = ''
  return groups.map(g => {
    const [a, b] = [parseDateKey(g[0]), parseDateKey(g[g.length - 1])]
    const name = (d) => d.toLocaleString('en-US', { month: 'short' })
    const start = `${name(a) === month ? '' : `${name(a)}\u00A0`}${a.getDate()}`
    month = name(b)
    if (g.length === 1) return start
    return name(a) === month ? `${start}–${b.getDate()}` : `${start} – ${month}\u00A0${b.getDate()}`
  }).join(', ')
}

const weekdays = (groups) => groups.map(g => [...new Set([g[0], g[g.length - 1]])]
  .map(d => parseDateKey(d).toLocaleString('en-US', { weekday: 'short' })).join('–')).join(', ')

/**
 * Dates for a list under a month heading: "20–21, 24–25". A run that continues past the
 * month reads "23–Oct 5", and "1–5" in the next month's own list.
 */
function shortDates(groups, prefix) {
  const name = (d) => d.toLocaleString('en-US', { month: 'short' })
  return groups.map(g => {
    const own = g.filter(d => d >= `${prefix}-01`)
    const [a, b] = [parseDateKey(own[0]), parseDateKey(own[own.length - 1])]
    if (own.length === 1) return String(a.getDate())
    if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()}`
    return `${a.getDate()}–\u200B${name(b)}\u00A0${b.getDate()}`
  }).join(', ')
}

export function buildModel(state) {
  const { events = {}, categories = [], schoolInfo = {}, settings = {} } = state
  const catMap = Object.fromEntries(categories.map(c => [c.id, c]))
  const ashkenaz = settings.shabbatLabel === 'Shabbos'
  const months = getAcademicMonths(settings.academicYear)
  const first = formatDateKey(months[0].year, months[0].month, 1)
  const lastM = months[months.length - 1]
  const last = formatDateKey(new Date(lastM.year, lastM.month + 1, 0))

  // Same event on several dates → one entry holding runs of consecutive dates
  const byKey = new Map()
  const expected = new Map()
  const warnings = []
  for (const dk of Object.keys(events).sort()) {
    for (const ev of events[dk] || []) {
      if (ev.category === 'rosh-chodesh') continue
      const label = cleanText(ev.label) || cleanText(catMap[ev.category]?.name) || 'Event'
      if (unprintable(ev.label)) warnings.push(`"${ev.label}" has letters the PDF fonts cannot print`)
      if (dk < first || dk > last) { warnings.push(`"${label}" (${dk}) is outside August–June, so no template shows it`); continue }
      const key = [ev.category, label, ev.time || '', ev.regularDismissal ? 1 : 0, ev.section || '', ev.gradeRange || '', ev.color || ''].join('|')
      if (!byKey.has(key)) {
        const cat = catMap[ev.category]
        byKey.set(key, { key, label, category: ev.category, detail: detailText(ev, cat, label), color: ev.color || cat?.color || '#8a8d8f', dates: [] })
      }
      const entry = byKey.get(key)
      if (!entry.dates.includes(dk)) entry.dates.push(dk)
      expected.set(`${dk}|${key}`, `${label} (${dk})`)
    }
  }
  const order = [...byKey.keys()]
  const runs = [...byKey.values()].flatMap(e => groupConsecutiveDates(e.dates).map(dates => ({ ...e, dates })))
  const toEntry = (group, prefix) => {
    const dates = group.flatMap(r => r.dates)
    return {
      ...group[0], dates,
      when: shortDates(group.map(r => r.dates), prefix),
      long: longDates(group.map(r => r.dates)),
      weekday: weekdays(group.map(r => r.dates)).replaceAll('Sat', ashkenaz ? 'Shabbos' : 'Shabbat'),
      ids: dates.map(d => `${d}|${group[0].key}`),
    }
  }
  const merge = (list, prefix) => {
    const groups = new Map()
    list.forEach(r => groups.set(r.key, [...(groups.get(r.key) || []), r]))
    return [...groups.values()].map(g => toEntry(g, prefix)).sort((a, b) => a.dates[0].localeCompare(b.dates[0]) || order.indexOf(a.key) - order.indexOf(b.key))
  }

  const roshChodesh = getRoshChodeshMap(settings.academicYear)
  const holidays = getHolidayMap(settings.academicYear)
  const spell = (name) => (ashkenaz && name === 'Tevet' ? 'Teves' : name)
  const toggles = settings.hebrewHolidayToggles || {}

  const monthModels = months.map(({ year, month }) => {
    const prefix = formatDateKey(year, month, 1).slice(0, 7)
    const days = getDaysInMonth(year, month).map(d => {
      const dk = formatDateKey(d)
      const h = holidays[dk]
      const hebrew = toHebrewDate(dk)
      return {
        dk, day: d.getDate(), dow: d.getDay(),
        entries: runs.filter(r => r.dates.includes(dk)),
        roshChodesh: roshChodesh[dk] ? spell(roshChodesh[dk]) : null,
        hebrewDate: `${hebrew.day} ${spell(hebrew.month)}`,
        holiday: h && toggles[h.group] !== false ? (ashkenaz ? h.ashkenaz : h.sephardi) : null,
      }
    })
    const offset = days[0].dow
    return {
      year, month, prefix, days, offset, weeks: Math.ceil((offset + days.length) / 7),
      name: days.length && parseDateKey(`${prefix}-01`).toLocaleString('en-US', { month: 'long' }),
      hebrew: getHebrewMonthLabel(year, month, settings.shabbatLabel),
      entries: merge(runs.filter(r => r.dates.some(d => d.startsWith(prefix))), prefix),   // everything touching this month
      starting: merge(runs.filter(r => r.dates[0].startsWith(prefix)), prefix),            // each event once, for year lists
    }
  })

  const shown = (id) => (settings.sidebarBlocks || []).find(b => b.id === id)?.visible !== false
  return {
    months: monthModels, expected, warnings,
    types: categories.map(c => ({ id: c.id, name: cleanText(c.name), color: c.color })),
    title: cleanText(settings.calendarTitle) || cleanText(schoolInfo.name) || 'School Calendar',
    school: cleanText(schoolInfo.name),
    years: `${months[0].year}–${lastM.year}`,
    hebrewYear: settings.showHebrewYear !== false ? cleanText(settings.hebrewYear) : '',
    legend: shown('legend') ? categories.filter(c => c.visible && c.id !== 'rosh-chodesh').map(c => ({ name: cleanText(c.name), color: c.color })) : [],
    hours: shown('hours') ? schoolHours(schoolInfo) : { rows: [], footnote: '' },
    otherInfo: shown('otherInfo') ? cleanText(schoolInfo.otherInfo) : '',
    contact: shown('contact')
      ? [schoolInfo.address, schoolInfo.phone && `Tel ${schoolInfo.phone}`.replace(/ /g, '\u00A0'), schoolInfo.fax && `Fax ${schoolInfo.fax}`.replace(/ /g, '\u00A0'), schoolInfo.email, schoolInfo.website].map(cleanText).filter(Boolean)
      : [],
    shabbat: settings.shabbatLabel || 'Shabbat',
    shadeShabbat: settings.shabbatHighlight !== false,
    draft: !!settings.draftWatermark,
  }
}
