import React from 'react'
import { useCalendar } from '../context/CalendarContext.jsx'
import MonthEventList from './MonthEventList.jsx'
import Icon from './Icon.jsx'
import { formatDateKey, getDaysInMonth } from '../utils/dateUtils.js'
import { visibleEvents } from '../utils/monthEntries.js'

/** The whole year's events in words, beneath the year view. */
export default function MonthEventsPanel({ onOpenModal }) {
  const { state, readOnly, academicMonths } = useCalendar()
  const { events, categories } = state
  const months = academicMonths.filter(({ year, month }) =>
    getDaysInMonth(year, month).some(d => visibleEvents(events[formatDateKey(d)], categories).length))
  if (!months.length) return null

  return (
    <section className="mx-3 md:mx-5 mb-24 md:mb-8 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-sm p-4">
      <h2 className="brand-text text-lg font-bold mb-3">All events</h2>
      <div className="columns-1 sm:columns-2 xl:columns-4 gap-6">
        {months.map(({ year, month }) => {
          const name = new Date(year, month, 1).toLocaleString('en-US', { month: 'long' })
          return (
            <div key={`${year}-${month}`} className="break-inside-avoid mb-5">
              <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-600 pb-1 mb-1">
                <h3 className="text-sm font-bold text-gray-900 dark:text-gray-50">{name} {year}</h3>
                {!readOnly && (
                  <button onClick={() => onOpenModal(formatDateKey(year, month, 1))} aria-label={`Add an event in ${name}`} title={`Add an event in ${name}`} className="p-1 rounded text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700">
                    <Icon name="plus" size={16} />
                  </button>
                )}
              </div>
              <MonthEventList year={year} month={month} onOpenModal={onOpenModal} />
            </div>
          )
        })}
      </div>
    </section>
  )
}
