import React, { useMemo } from 'react'
import { useCalendar } from '../context/CalendarContext.jsx'
import DayCell from './DayCell.jsx'
import MonthEventList from './MonthEventList.jsx'
import MonthNote from './MonthNote.jsx'
import Icon from './Icon.jsx'
import { getDaysInMonth, formatDateKey } from '../utils/dateUtils.js'
import { countSchoolDays } from '../utils/schoolDays.js'
import { getHebrewMonthLabel } from '../data/hebrewMonthNames.js'

/** One month in the year view. */
export default function MonthBlock({ year, month, onOpenModal, onOpenMonth, highlightDates }) {
  const { state, dispatch, readOnly } = useCalendar()
  const { settings, events } = state
  const shabbat = settings.shabbatLabel || 'Shabbat'
  const days = useMemo(() => getDaysInMonth(year, month), [year, month])
  const name = days[0].toLocaleString('en-US', { month: 'long' })
  const hasEvents = days.some(d => events[formatDateKey(d)]?.length)

  // Student days this month: Mon–Fri within the school year, minus no-school and staff-only days
  const schoolDays = useMemo(() => {
    const start = formatDateKey(days[0])
    const end = formatDateKey(days[days.length - 1])
    const first = settings.firstDayOfSchool > start ? settings.firstDayOfSchool : start
    const last = settings.lastDayOfSchool && settings.lastDayOfSchool < end ? settings.lastDayOfSchool : end
    return countSchoolDays(first, last, events)?.student ?? 0
  }, [days, events, settings.firstDayOfSchool, settings.lastDayOfSchool])

  const handleClear = () => {
    if (readOnly) return
    if (confirm(`Remove all events in ${name} ${year}?`)) dispatch({ type: 'RESET_MONTH', year, month })
  }

  return (
    <section className="month-block group bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm p-3">
      <div className="flex items-start justify-between gap-2 mb-2">
        <button onClick={onOpenMonth} className="text-left rounded hover:underline underline-offset-4" title={`Open ${name}`}>
          <h3 className="brand-text text-base font-bold leading-tight">{name} <span className="font-medium">{year}</span></h3>
          <p className="text-xs text-gray-600 dark:text-gray-300">{getHebrewMonthLabel(year, month, shabbat)}</p>
        </button>
        <div className="flex items-center gap-1 text-xs text-gray-600 dark:text-gray-300 whitespace-nowrap">
          {schoolDays} school days
          {!readOnly && hasEvents && (
            <button onClick={handleClear} aria-label={`Remove all events in ${name}`} title={`Remove all events in ${name}`} className="p-1 -mr-1 rounded opacity-0 [@media(hover:none)]:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-gray-100 dark:hover:bg-gray-700 transition">
              <Icon name="trash" size={15} />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-7 gap-0.5">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sh'].map(d => (
          <div key={d} className="text-center text-[11px] font-semibold text-gray-600 dark:text-gray-300 pb-1">{d}</div>
        ))}
        {Array.from({ length: days[0].getDay() }, (_, i) => <div key={`b${i}`} />)}
        {days.map(d => <DayCell key={d.getDate()} date={d} onOpenModal={onOpenModal} highlighted={!!highlightDates?.includes(formatDateKey(d))} />)}
      </div>

      {settings.eventsPanel !== 'bottom' && (
        <div className="mt-2 pt-2 border-t border-gray-100 dark:border-gray-700 space-y-1.5">
          <MonthEventList year={year} month={month} onOpenModal={onOpenModal} />
          <MonthNote year={year} month={month} />
        </div>
      )}
    </section>
  )
}
