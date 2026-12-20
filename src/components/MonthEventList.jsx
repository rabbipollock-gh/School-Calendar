import React, { useMemo } from 'react'
import { useCalendar } from '../context/CalendarContext.jsx'
import { monthEntries } from '../utils/monthEntries.js'

/** Every event in a month, in words. `large` is the roomy version under the month view. */
export default function MonthEventList({ year, month, onOpenModal, large = false }) {
  const { state } = useCalendar()
  const { events, categories, settings } = state
  const entries = useMemo(
    () => monthEntries(events, categories, year, month, settings.shabbatLabel),
    [events, categories, year, month, settings.shabbatLabel]
  )
  if (!entries.length) return large ? <p className="text-sm text-gray-600 dark:text-gray-300 px-2 py-3">No events this month.</p> : null

  return (
    <ul className={large ? 'divide-y divide-gray-100 dark:divide-gray-700' : ''}>
      {entries.map(e => (
        <li key={e.key}>
          <button
            onClick={() => onOpenModal(e.firstDate)}
            className={`w-full flex text-left rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition ${large ? 'gap-3 px-2 py-2.5 text-[15px]' : 'gap-2 px-1.5 py-1 text-[13px]'} leading-snug`}
          >
            <span className="w-1 self-stretch rounded-full shrink-0" style={{ backgroundColor: e.color }} />
            <span className={`shrink-0 ${large ? 'w-24' : 'w-[4.2rem]'}`}>
              <span className="font-semibold text-gray-900 dark:text-gray-50">{e.when.replace(/–/g, '\u2060–\u2060')}</span>
              {large && <span className="block text-[13px] text-gray-600 dark:text-gray-300">{e.weekday}</span>}
            </span>
            <span className="min-w-0 text-gray-800 dark:text-gray-100">
              {e.label}
              {e.detail && <span className={`text-gray-600 dark:text-gray-300 ${large ? 'block text-[13px]' : ''}`}>{large ? e.detail : ` (${e.detail})`}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
