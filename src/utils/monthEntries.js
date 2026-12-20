// What the screen shows for one month: the event list, and the bars inside the weeks.
import { formatDateKey, getDaysInMonth, groupConsecutiveDates, parseDateKey } from './dateUtils.js'
import { detailText } from './pdf/model.js'

const eventKey = (ev) => [ev.category, ev.label, ev.time || '', ev.regularDismissal ? 1 : 0, ev.section || '', ev.gradeRange || '', ev.color || ''].join('|')

/** Events of a visible type, apart from Rosh Chodesh, which every view shows as a badge. */
export function visibleEvents(dayEvents, categories) {
  const hidden = new Set(categories.filter(c => !c.visible).map(c => c.id))
  return (dayEvents || []).filter(e => e.category !== 'rosh-chodesh' && !hidden.has(e.category))
}

/** Color, label and "Kodesh Only, Y-8, 12pm dismissal" for one event. */
export function describeEvent(ev, categories) {
  const category = categories.find(c => c.id === ev.category)
  return { label: ev.label, detail: detailText(ev, category, ev.label || ''), color: ev.color || category?.color || '#6b7280' }
}

function shortRange(dates) {
  const [a, b] = [parseDateKey(dates[0]), parseDateKey(dates[dates.length - 1])]
  return dates.length === 1 ? String(a.getDate()) : `${a.getDate()}–${b.getDate()}`
}

/** One line per event in a month: { when: "20–21, 24–25", weekday: "Thu–Fri, Mon–Tue", ... } */
export function monthEntries(events, categories, year, month, shabbat = 'Shabbat') {
  const groups = new Map()
  for (const date of getDaysInMonth(year, month)) {
    const dk = formatDateKey(date)
    for (const ev of visibleEvents(events[dk], categories)) {
      const key = eventKey(ev)
      if (!groups.has(key)) groups.set(key, { key, ...describeEvent(ev, categories), dates: [] })
      const g = groups.get(key)
      if (!g.dates.includes(dk)) g.dates.push(dk)
    }
  }
  const dayName = (dk) => {
    const d = parseDateKey(dk)
    return d.getDay() === 6 ? shabbat : d.toLocaleString('en-US', { weekday: 'short' })
  }
  return [...groups.values()].map(g => {
    const runs = groupConsecutiveDates(g.dates)
    return {
      ...g, firstDate: g.dates[0],
      when: runs.map(shortRange).join(', '),
      weekday: runs.map(r => [...new Set([r[0], r[r.length - 1]])].map(dayName).join('–')).join(', '),
    }
  })
}

/**
 * Weeks of a month with their event bars. Each week is { days: 7 dates or null, lanes },
 * a lane holds bars that do not touch: { c0, c1, firstDate, label, detail, color }.
 */
export function monthWeeks(events, categories, year, month) {
  const days = getDaysInMonth(year, month)
  const offset = days[0].getDay()
  const count = Math.ceil((offset + days.length) / 7)
  return Array.from({ length: count }, (_, w) => {
    const week = Array.from({ length: 7 }, (_, c) => days[w * 7 + c - offset] || null)
    const bars = []
    const open = new Map()   // bars that reached the previous day
    week.forEach((date, c) => {
      if (!date) return
      const dk = formatDateKey(date)
      for (const ev of visibleEvents(events[dk], categories)) {
        const key = eventKey(ev)
        const last = open.get(key)
        if (last && last.c1 >= c - 1) { last.c1 = c; continue }
        const bar = { key: `${key}|${dk}`, c0: c, c1: c, firstDate: dk, ...describeEvent(ev, categories) }
        bars.push(bar)
        open.set(key, bar)
      }
    })
    const lanes = []
    for (const b of bars.sort((p, q) => p.c0 - q.c0 || q.c1 - p.c1)) {
      const lane = lanes.find(l => l[l.length - 1].c1 < b.c0)
      if (lane) lane.push(b); else lanes.push([b])
    }
    return { days: week, lanes }
  })
}
