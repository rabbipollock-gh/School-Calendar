// Suggests a new year's events from the year before. Wording is for someone
// looking at the NEW calendar, so the source is always "last year".
//
//  • Jewish events keep their place relative to the holiday (Hebrew date)
//  • Legal holidays follow their own rule (Labor Day, Thanksgiving…)
//  • "School Resumes" follows the break before it
//  • Everything else keeps the same week and weekday
//
// Anything a person should look at carries a `note`.
import { addDays, fromHebrewDate, hebrewYearFor, weekday } from './hebrewDate.js'
import { getHolidayMap, getTaanisEsther, getYomHaatzmaut, pushedOffShabbos } from '../data/hebrewCalendar.js'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Shabbos']
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)
const range = (from, to) => Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => addDays(from, i))
const isWeekend = (dk) => weekday(dk) === 0 || weekday(dk) === 6
const short = (dk) => new Date(dk + 'T00:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const cap = (s) => s[0].toUpperCase() + s.slice(1)
const startYearOf = (academicYear) => parseInt(academicYear, 10)

// ── Jewish anchors ────────────────────────────────────────────────────────
// First match wins, so fasts come before the holidays they sit next to.
const JEWISH = [
  { match: /tisha b|9 av/i,                 name: "Tisha B'Av",       date: hy => pushedOffShabbos(fromHebrewDate(hy - 1, 'Av', 9)) },
  { match: /gedal/i,                        name: 'Tzom Gedalya',     date: hy => pushedOffShabbos(fromHebrewDate(hy, 'Tishrei', 3)) },
  { match: /rosh hashan/i,                  name: 'Rosh Hashana',     date: hy => fromHebrewDate(hy, 'Tishrei', 1) },
  { match: /yom kippur/i,                   name: 'Yom Kippur',       date: hy => fromHebrewDate(hy, 'Tishrei', 10) },
  { match: /suk+o|simchas torah|simchat torah|hoshana|atzere/i, name: 'Sukkos', date: hy => fromHebrewDate(hy, 'Tishrei', 15) },
  { match: /chanuk|hanuk/i,                 name: 'Chanukah',         date: hy => fromHebrewDate(hy, 'Kislev', 25) },
  { match: /asara b/i,                      name: "Asara B'Teves",    date: hy => fromHebrewDate(hy, 'Tevet', 10) },
  { match: /tu b/i,                         name: "Tu B'Shvat",       date: hy => fromHebrewDate(hy, 'Shvat', 15) },
  { match: /esther/i,                       name: 'Taanis Esther',    date: getTaanisEsther },
  { match: /purim/i,                        name: 'Purim',            date: hy => fromHebrewDate(hy, 'Adar', 14) },
  { match: /pesach|passover/i,              name: 'Pesach',           date: hy => fromHebrewDate(hy, 'Nissan', 15) },
  { match: /zikaron/i,                      name: 'Yom HaZikaron',    date: hy => addDays(getYomHaatzmaut(hy), -1) },
  { match: /atzma/i,                        name: 'Yom HaAtzmaut',    date: getYomHaatzmaut },
  { match: /lag b/i,                        name: "Lag B'Omer",       date: hy => fromHebrewDate(hy, 'Iyar', 18) },
  { match: /shavuo/i,                       name: 'Shavuos',          date: hy => fromHebrewDate(hy, 'Sivan', 6) },
  { match: /tammuz|tamuz/i,                 name: "17 B'Tammuz",      date: hy => pushedOffShabbos(fromHebrewDate(hy, 'Tammuz', 17)) },
]
const MAX_DISTANCE = 21 // days between an event and the holiday in its name

// ── Legal holidays ────────────────────────────────────────────────────────
const pad = (n) => String(n).padStart(2, '0')
/** nth (1-based) weekday of a month; n = -1 for the last */
function nthWeekday(year, month, dow, n) {
  if (n > 0) {
    const first = `${year}-${pad(month)}-01`
    return addDays(first, ((dow - weekday(first) + 7) % 7) + (n - 1) * 7)
  }
  const last = addDays(`${month === 12 ? year + 1 : year}-${pad((month % 12) + 1)}-01`, -1)
  return addDays(last, -((weekday(last) - dow + 7) % 7))
}
/** Legal holidays in a school year starting in fall `y`. */
const legalHolidays = (y) => ({
  'Labor Day': nthWeekday(y, 9, 1, 1),
  'Columbus Day': nthWeekday(y, 10, 1, 2),
  'Veterans Day': `${y}-11-11`,
  'Thanksgiving': nthWeekday(y, 11, 4, 4),
  'the day after Thanksgiving': addDays(nthWeekday(y, 11, 4, 4), 1),
  "New Year's Day": `${y + 1}-01-01`,
  'MLK Day': nthWeekday(y + 1, 1, 1, 3),
  "Presidents' Day": nthWeekday(y + 1, 2, 1, 3),
  'Memorial Day': nthWeekday(y + 1, 5, 1, -1),
  'Juneteenth': `${y + 1}-06-19`,
})

/** Keeps the week relative to Labor Day (fall) or Memorial Day (spring), so
 *  dates don't creep earlier over the years the way a flat 52 weeks would. */
function sameWeek(dk, fromY) {
  const anchor = dk < `${fromY + 1}-01-01` ? 'Labor Day' : 'Memorial Day'
  return addDays(dk, daysBetween(legalHolidays(fromY)[anchor], legalHolidays(fromY + 1)[anchor]))
}

// ── Grouping ──────────────────────────────────────────────────────────────
function eventKey(ev) {
  const details = { ...ev }
  delete details.id
  return JSON.stringify(Object.entries(details).filter(([, v]) => v !== undefined && v !== '').sort())
}

/** Consecutive days of the same event become one item; a weekend gap is allowed. */
export function groupEvents(events) {
  const open = new Map()
  const groups = []
  for (const dk of Object.keys(events).sort()) {
    for (const ev of events[dk] || []) {
      if (ev.category === 'rosh-chodesh') continue
      const key = eventKey(ev)
      const g = open.get(key)
      const last = g?.dates.at(-1)
      const continues = last && dk > last && range(addDays(last, 1), dk).slice(0, -1).every(isWeekend)
      if (continues) { g.dates.push(dk); continue }
      const details = { ...ev }
      delete details.id
      const next = { event: details, dates: [dk] }
      open.set(key, next)
      groups.push(next)
    }
  }
  return groups
}

/** The days an item covers when its dates are changed by hand. An item that
 *  skipped the weekend (like staff in-service) still skips it. */
export function rescheduleDates(item, from, to) {
  const all = range(from, to)
  const skipsWeekend = item.fromDates.length > 1 && !item.fromDates.some(isWeekend)
  return skipsWeekend ? all.filter(d => !isWeekend(d)) : all
}

// ── Rules ─────────────────────────────────────────────────────────────────
const shiftAll = (dates, days) => dates.map(d => addDays(d, days))

function placeJewish(group, anchorRule, ctx) {
  const was = anchorRule.date(ctx.fromHy)
  const now = anchorRule.date(ctx.toHy)
  if (Math.abs(daysBetween(was, group.dates[0])) > MAX_DISTANCE) return null

  let dates = shiftAll(group.dates, daysBetween(was, now))
  const isBreak = group.event.category === 'no-school' && dates.length >= 4
  const reason = `Follows ${anchorRule.name}, which is ${short(now)} (last year ${short(was)})`
  const notes = []

  if (isBreak) {
    // School can't resume on a weekend, so carry the break through it
    while (isWeekend(addDays(dates.at(-1), 1))) dates = [...dates, addDays(dates.at(-1), 1)]
    if (weekday(was) !== weekday(now)) {
      notes.push(`${anchorRule.name} starts on a ${DAYS[weekday(now)]} instead of a ${DAYS[weekday(was)]}, so check the first and last days.`)
    }
  } else if (dates.length === 1 && isWeekend(dates[0]) && !isWeekend(group.dates[0])) {
    notes.push(`This falls on ${DAYS[weekday(dates[0])]}. Last year it was a ${DAYS[weekday(group.dates[0])]}.`)
  }
  if (group.event.category === 'no-school') {
    const [first, last] = [dates[0], dates.at(-1)]
    if (weekday(first) === 2 && weekday(group.dates[0]) !== 2) notes.push(`That leaves ${short(addDays(first, -1))} as a single school day before it.`)
    if (weekday(last) === 4 && weekday(group.dates.at(-1)) !== 4) notes.push(`That leaves ${short(addDays(last, 1))} as a single school day after it.`)
  }
  return { dates, reason, notes }
}

function placeLegal(group, ctx) {
  const was = legalHolidays(ctx.fromY)
  const now = legalHolidays(ctx.fromY + 1)
  const start = group.dates[0]
  const name = Object.keys(was).find(n => was[n] === start)
  if (name) {
    // A fixed date on a weekend is observed on the nearest weekday
    const day = now[name]
    const observed = weekday(day) === 6 ? addDays(day, -1) : weekday(day) === 0 ? addDays(day, 1) : day
    const moved = observed !== day
    return {
      dates: shiftAll(group.dates, daysBetween(start, observed)),
      reason: cap(moved ? `${name} is on ${DAYS[weekday(day)]}, so it's observed ${short(observed)}` : `${name} is ${short(observed)}`),
      notes: moved ? [`${name} falls on ${DAYS[weekday(day)]}. Check whether you still want this day.`] : [],
    }
  }
  // Conferences are set against the Presidents' Day weekend
  const toPresidents = daysBetween(was["Presidents' Day"], start)
  if (Math.abs(toPresidents) <= 1) {
    const dates = shiftAll(group.dates, daysBetween(was["Presidents' Day"], now["Presidents' Day"]))
    return { dates, reason: `Presidents' Day weekend (${short(now["Presidents' Day"])})`, notes: [] }
  }
  return null
}

function placeNearHoliday(group, ctx) {
  const { label } = group.event
  const start = group.dates[0]
  if (/dress.?up|costume/i.test(label)) {
    const was = fromHebrewDate(ctx.fromHy, 'Adar', 14)
    const ahead = daysBetween(start, was)
    if (ahead >= 0 && ahead <= 10) {
      let dk = addDays(fromHebrewDate(ctx.toHy, 'Adar', 14), -1)
      while (weekday(dk) !== weekday(start)) dk = addDays(dk, -1)
      return { dates: [dk], reason: `The ${DAYS[weekday(dk)]} before Purim`, notes: [] }
    }
  }
  if (/late start/i.test(label)) {
    const wasYk = fromHebrewDate(ctx.fromHy, 'Tishrei', 10)
    if (addDays(wasYk, 1) === start) {
      return { dates: [addDays(fromHebrewDate(ctx.toHy, 'Tishrei', 10), 1)], reason: 'The day after Yom Kippur', notes: [] }
    }
  }
  return null
}

/** "Yom Kippur" on the day before Yom Kippur is really Erev Yom Kippur. */
function splitErev(item, holidays) {
  const { label } = item.event
  const isDay = (dk) => holidays[dk]?.ashkenaz === label || holidays[dk]?.sephardi === label
  const [first, second] = item.dates
  if (!second || isDay(first) || !isDay(second)) return [item]
  return [
    { ...item, event: { ...item.event, label: `Erev ${label}` }, fromDates: item.fromDates.slice(0, 1), dates: [first], reason: `${item.reason}. Last year both days were labeled “${label}”` },
    { ...item, fromDates: item.fromDates.slice(1), dates: item.dates.slice(1) },
  ]
}

/**
 * @param {object} source a full calendar state for the year being copied
 * @returns {{ items: Item[], firstDayOfSchool: string, lastDayOfSchool: string }}
 *   Item = { id, event, fromDates, dates, reason, note }
 */
export function planNextYear(source) {
  const fromYear = source.settings.academicYear
  const fromY = startYearOf(fromYear)
  const toYear = `${fromY + 1}-${fromY + 2}`
  const ctx = { fromY, fromHy: hebrewYearFor(fromYear), toHy: hebrewYearFor(toYear) }
  const holidays = getHolidayMap(toYear)

  const groups = groupEvents(source.events)
  const isResume = (g) => /school resumes|back to school$/i.test(g.event.label)
  const place = (g) => {
    const jewish = JEWISH.find(a => a.match.test(g.event.label))
    return (jewish && placeJewish(g, jewish, ctx))
      || placeNearHoliday(g, ctx)
      || placeLegal(g, ctx)
      || {
        dates: g.dates.map(d => sameWeek(d, fromY)),
        reason: `Same week and ${g.dates.length > 1 ? 'weekdays' : 'weekday'} as last year`,
        notes: [],
      }
  }

  const placed = groups.filter(g => !isResume(g)).map(g => ({ event: g.event, fromDates: g.dates, ...place(g) }))
  for (const g of groups.filter(isResume)) {
    const before = placed.filter(p => p.event.category === 'no-school' && p.fromDates.at(-1) < g.dates[0])
      .sort((a, b) => a.fromDates.at(-1).localeCompare(b.fromDates.at(-1))).at(-1)
    if (before && daysBetween(before.fromDates.at(-1), g.dates[0]) <= 3) {
      let dk = addDays(before.dates.at(-1), 1)
      while (isWeekend(dk)) dk = addDays(dk, 1)
      placed.push({ event: g.event, fromDates: g.dates, dates: [dk], reason: `First weekday after ${before.event.label}`, notes: before.notes.length ? [`Change this too if you change the ${before.event.label} dates.`] : [] })
    } else {
      placed.push({ event: g.event, fromDates: g.dates, ...place(g) })
    }
  }

  const items = placed.flatMap(p => splitErev(p, holidays)).sort((a, b) => a.dates[0].localeCompare(b.dates[0]) || a.fromDates[0].localeCompare(b.fromDates[0]))

  // Things that now land on top of each other, or on a day school is closed
  const NOT_CLOSED = new Set(['tu-bshvat', 'lag-baomer', 'minor-fasts', 'yom-hazikaron', 'yom-haatzmaut', 'chanuka', 'purim'])
  const overlapped = (a, b) => a.dates.some(d => b.dates.includes(d))
  const overlappedBefore = (a, b) => a.fromDates.some(d => b.fromDates.includes(d))
  for (const item of items) {
    const clash = items.find(o => o !== item && overlapped(item, o) && !overlappedBefore(item, o))
    if (clash) item.notes = [...item.notes, `Same day as “${clash.event.label}”. You may only need one.`]
    if (item.event.category !== 'no-school') {
      const day = item.dates.find(d => holidays[d] && !NOT_CLOSED.has(holidays[d].group))
      if (day) item.notes = [...item.notes, `${short(day)} is ${holidays[day].ashkenaz}.`]
    }
  }

  const { firstDayOfSchool, lastDayOfSchool } = source.settings
  return {
    items: items.map(({ notes, ...item }) => ({
      ...item,
      id: `${item.event.category}|${item.event.label}|${item.event.time || ''}|${item.fromDates[0]}`,
      note: [...new Set(notes)].join(' '),
    })),
    firstDayOfSchool: firstDayOfSchool ? sameWeek(firstDayOfSchool, fromY) : '',
    lastDayOfSchool: lastDayOfSchool ? sameWeek(lastDayOfSchool, fromY) : '',
  }
}
