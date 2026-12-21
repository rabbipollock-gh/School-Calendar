import React, { useEffect } from 'react'
import { useCalendar } from '../context/CalendarContext.jsx'
import MonthBlock from './MonthBlock.jsx'
import MonthView from './MonthView.jsx'
import MonthEventsPanel from './MonthEventsPanel.jsx'
import { formatDateKey, parseDateKey } from '../utils/dateUtils.js'

const STEP = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

/** Arrow keys move between days, across months. */
function moveFocus(e) {
  const from = e.target.closest?.('[data-date]')?.dataset.date
  if (!from || !STEP[e.key]) return
  e.preventDefault()
  const to = parseDateKey(from)
  to.setDate(to.getDate() + STEP[e.key])
  document.querySelector(`[data-date="${formatDateKey(to)}"]`)?.focus()
}

export default function CalendarGrid({ view, monthIndex, onChangeMonth, onOpenMonth, onOpenModal, highlightDates }) {
  const { state, academicMonths } = useCalendar()

  useEffect(() => {
    const first = highlightDates?.[0]
    if (!first) return
    const t = setTimeout(() => document.querySelector(`[data-date="${first}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100)
    return () => clearTimeout(t)
  }, [highlightDates])

  return (
    <div onKeyDown={moveFocus}>
      {view === 'month' ? (
        <MonthView index={monthIndex} onChangeIndex={onChangeMonth} onOpenModal={onOpenModal} highlightDates={highlightDates} />
      ) : (
        <>
          <div id="calendar-grid" className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 items-start gap-4 p-3 md:p-5 pb-24 md:pb-5">
            {academicMonths.map(({ year, month }, i) => (
              <MonthBlock key={`${year}-${month}`} year={year} month={month} onOpenModal={onOpenModal} onOpenMonth={() => onOpenMonth(i)} highlightDates={highlightDates} />
            ))}
          </div>
          {state.settings.eventsPanel === 'bottom' && <MonthEventsPanel onOpenModal={onOpenModal} />}
        </>
      )}
    </div>
  )
}
