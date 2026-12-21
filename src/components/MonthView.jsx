import React, { useMemo, useRef } from 'react'
import { useCalendar } from '../context/CalendarContext.jsx'
import { formatDateKey } from '../utils/dateUtils.js'
import { monthWeeks } from '../utils/monthEntries.js'
import { dayInfo } from '../utils/dayInfo.js'
import { textOn } from '../utils/pdf/sheet.js'
import { getHebrewMonthLabel } from '../data/hebrewMonthNames.js'
import Icon from './Icon.jsx'
import MonthEventList from './MonthEventList.jsx'
import MonthNote from './MonthNote.jsx'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
const navButton = 'no-print h-10 w-10 flex items-center justify-center rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-35 disabled:hover:bg-white transition'

/** One large month, with the name of every event written inside its days. */
export default function MonthView({ index, onChangeIndex, onOpenModal, highlightDates }) {
  const { state, academicMonths, schoolDayMap } = useCalendar()
  const { events, categories, settings } = state
  const { year, month } = academicMonths[index]
  const weeks = useMemo(() => monthWeeks(events, categories, year, month), [events, categories, year, month])
  const shabbat = settings.shabbatLabel || 'Shabbat'
  const today = formatDateKey(new Date())
  const go = (step) => onChangeIndex(Math.min(academicMonths.length - 1, Math.max(0, index + step)))

  // Swipe between months on a phone
  const touch = useRef(null)
  const onTouchStart = (e) => { touch.current = [e.touches[0].clientX, e.touches[0].clientY] }
  const onTouchEnd = (e) => {
    if (!touch.current) return
    const dx = e.changedTouches[0].clientX - touch.current[0]
    const dy = e.changedTouches[0].clientY - touch.current[1]
    touch.current = null
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) go(dx < 0 ? 1 : -1)
  }

  return (
    <div className="month-page p-3 md:p-5 pb-24 md:pb-8 max-w-[1500px] mx-auto">
      <div className="flex items-center gap-2 mb-3">
        <button className={navButton} onClick={() => go(-1)} disabled={index === 0} aria-label="Previous month"><Icon name="left" /></button>
        <button className={navButton} onClick={() => go(1)} disabled={index === academicMonths.length - 1} aria-label="Next month"><Icon name="right" /></button>
        <div className="ml-1 min-w-0">
          <h2 className="brand-text text-xl md:text-2xl font-bold leading-tight">
            {new Date(year, month, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' })}
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-300 leading-tight">{getHebrewMonthLabel(year, month, shabbat)}</p>
        </div>
        <label className="no-print ml-auto hidden md:block">
          <span className="sr-only">Go to month</span>
          <select
            value={index}
            onChange={e => onChangeIndex(Number(e.target.value))}
            className="h-10 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 text-sm px-3"
          >
            {academicMonths.map((m, i) => (
              <option key={i} value={i}>{new Date(m.year, m.month, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' })}</option>
            ))}
          </select>
        </label>
      </div>

      <div
        className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden shadow-sm"
        onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
      >
        <div className="grid grid-cols-7 border-b border-gray-200 dark:border-gray-700">
          {[...WEEKDAYS, shabbat].map((d, i) => (
            <div key={d} className={`py-2 text-center text-xs md:text-sm font-semibold text-gray-700 dark:text-gray-200 ${i === 6 && settings.shabbatHighlight ? 'shabbat-day' : ''}`}>
              <span className="md:hidden">{d.slice(0, i === 6 ? 2 : 3)}</span>
              <span className="hidden md:inline">{d}</span>
            </div>
          ))}
        </div>

        {weeks.map(({ days, lanes }, w) => {
          const infos = days.map(d => d && dayInfo(formatDateKey(d), settings))
          return (
          <div
            key={w}
            className="relative grid grid-cols-7 min-h-[58px] md:min-h-[108px] border-b last:border-b-0 border-gray-200 dark:border-gray-700"
            style={{ gridTemplateRows: `${'auto '.repeat(lanes.length + 1)}1fr` }}
          >
            {days.map((date, c) => {
              const span = { gridColumn: c + 1, gridRow: `1 / span ${lanes.length + 2}` }
              const shade = c === 6 && settings.shabbatHighlight ? 'shabbat-day' : ''
              if (!date) return <div key={c} style={span} className={`border-r last:border-r-0 border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 ${shade}`} />
              const dk = formatDateKey(date)
              const info = infos[c]
              const names = lanes.flat().filter(b => b.c0 <= c && b.c1 >= c).map(b => b.label)
              const special = [info.roshChodesh, info.holiday?.name].filter(Boolean)
              return (
                <React.Fragment key={c}>
                <button
                  style={span} data-date={dk} onClick={() => onOpenModal(dk)}
                  aria-label={[date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), ...names, ...special].join(', ')}
                  className={`min-w-0 overflow-hidden flex flex-col text-left p-1 md:p-1.5 ${c < 6 ? 'border-r border-gray-100 dark:border-gray-700' : ''} hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors ${shade} ${highlightDates?.includes(dk) ? 'highlighted' : ''}`}
                >
                  {schoolDayMap?.[dk] && <span className="hidden md:block mt-auto pt-1 text-[11px] text-gray-600 dark:text-gray-400">Day {schoolDayMap[dk]}</span>}
                </button>
                {/* The date sits in the first row, which grows to fit it, so the bars always start beneath */}
                <span aria-hidden="true" style={{ gridColumn: c + 1, gridRow: 1 }} className="relative min-w-0 min-h-[30px] p-1 md:p-1.5 flex flex-wrap items-start justify-between gap-x-1 pointer-events-none">
                    <span className={`text-[15px] md:text-base font-semibold leading-none h-[26px] min-w-[26px] flex items-center ${dk === today ? 'justify-center rounded-full brand-fill' : 'text-gray-900 dark:text-gray-50'}`}>{date.getDate()}</span>
                    <span className="hidden md:block ml-auto max-w-full text-right text-[11px] leading-tight text-gray-600 dark:text-gray-300">
                      {info.hebrewDate}
                      {special.map(s => <span key={s} className="block font-semibold text-amber-800 dark:text-amber-300">{s}</span>)}
                    </span>
                    {special.length > 0 && <span className="md:hidden mt-2 mr-0.5 h-1.5 w-1.5 rounded-full bg-amber-600 dark:bg-amber-300" />}
                  </span>
                </React.Fragment>
              )
            })}

            {lanes.flatMap((lane, l) => lane.map(b => (
              <button
                key={b.key} onClick={() => onOpenModal(b.firstDate)} tabIndex={-1} aria-hidden="true"
                style={{ gridRow: l + 2, gridColumn: `${b.c0 + 1} / ${b.c1 + 2}`, backgroundColor: b.color, color: textOn(b.color) }}
                className="event-bar relative z-10 self-start mx-0.5 md:mx-1 mb-1 h-2 md:h-auto rounded md:rounded-md md:px-2 md:py-1 text-left text-[13px] leading-snug hover:brightness-95 transition"
              >
                <span className="hidden md:block break-words"><strong className="font-semibold">{b.label}</strong>{b.detail && <span> {b.detail}</span>}</span>
              </button>
            )))}
            {/* Keeps the school day number clear of the bars */}
            <div style={{ gridRow: lanes.length + 2, gridColumn: '1 / -1' }} className="md:min-h-[24px] pointer-events-none" />
          </div>
          )
        })}
      </div>

      <section className="mt-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-3 md:p-4 shadow-sm">
        <h3 className="brand-text text-base font-bold px-2 mb-1">Events this month</h3>
        <MonthEventList year={year} month={month} onOpenModal={onOpenModal} large />
        <div className="px-2 pt-3"><MonthNote year={year} month={month} /></div>
      </section>
    </div>
  )
}
