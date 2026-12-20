import React from 'react'
import { useCalendar } from '../context/CalendarContext.jsx'

/** Free-text note the school keeps for a month. */
export default function MonthNote({ year, month }) {
  const { state, dispatch, readOnly } = useCalendar()
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`
  const note = state.settings.monthNotes?.[monthKey] || ''
  const name = new Date(year, month, 1).toLocaleString('en-US', { month: 'long' })
  if (readOnly) return note ? <p className="text-[13px] text-gray-700 dark:text-gray-200 whitespace-pre-wrap">{note}</p> : null
  return (
    <textarea
      value={note}
      onChange={e => dispatch({ type: 'SET_MONTH_NOTE', monthKey, note: e.target.value })}
      placeholder={`Add a note for ${name}`}
      aria-label={`Note for ${name}`}
      rows={note ? 2 : 1}
      className="w-full text-[13px] text-gray-800 dark:text-gray-100 bg-transparent border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 py-1.5 resize-y outline-none focus:border-blue-500 placeholder-gray-500 dark:placeholder-gray-400"
    />
  )
}
