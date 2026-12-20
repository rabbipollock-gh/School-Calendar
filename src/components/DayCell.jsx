import React, { useEffect, useRef, useState } from 'react'
import { useCalendar } from '../context/CalendarContext.jsx'
import { formatDateKey } from '../utils/dateUtils.js'
import { describeEvent, visibleEvents } from '../utils/monthEntries.js'
import { dayInfo } from '../utils/dayInfo.js'
import { textOn } from '../utils/pdf/sheet.js'

const HEIGHT = { compact: 'min-h-[30px]', minimal: 'min-h-[48px]' }

/** A day in the year view: the number, the event color, and a card of details on hover or focus. */
export default function DayCell({ date, onOpenModal, highlighted }) {
  const { state, schoolDayMap } = useCalendar()
  const { events, categories, settings } = state
  const dateKey = formatDateKey(date)
  const dow = date.getDay()
  const list = visibleEvents(events[dateKey], categories).map(e => describeEvent(e, categories))
  const info = dayInfo(dateKey, settings)
  const special = [info.roshChodesh, info.holiday && `${info.holiday.icon || ''} ${info.holiday.name}`.trim()].filter(Boolean)
  const schoolDay = schoolDayMap?.[dateKey]
  const filled = settings.cellStyle === 'filled' && list.length > 0
  const colors = [...new Set(list.map(e => e.color))]

  const [card, setCard] = useState(null)   // { left, up }
  const timer = useRef(null)
  const show = (el, delay) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const r = el.getBoundingClientRect()
      setCard({ left: r.left + 260 > window.innerWidth || dow >= 4, up: r.bottom + 180 > window.innerHeight })
    }, delay)
  }
  const hide = () => { clearTimeout(timer.current); setCard(null) }
  useEffect(() => () => clearTimeout(timer.current), [])

  const isToday = dateKey === formatDateKey(new Date())
  return (
    <button
      data-date={dateKey}
      onClick={() => onOpenModal(dateKey)}
      onMouseEnter={e => show(e.currentTarget, 250)} onMouseLeave={hide}
      onFocus={e => e.currentTarget.matches(':focus-visible') && show(e.currentTarget, 0)} onBlur={hide}
      tabIndex={date.getDate() === 1 ? 0 : -1}
      aria-label={[date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), ...list.map(e => e.label), ...special].join(', ')}
      style={filled ? { backgroundColor: colors[0], color: textOn(colors[0]) } : undefined}
      className={`relative w-full flex flex-col items-center justify-center rounded-md text-[13px] font-semibold leading-none ${HEIGHT[settings.template] || 'min-h-[38px]'}
        ${filled ? 'hover:brightness-95' : `text-gray-900 dark:text-gray-50 hover:bg-gray-100 dark:hover:bg-gray-700 ${dow === 6 && settings.shabbatHighlight ? 'shabbat-day' : ''}`}
        ${isToday ? 'ring-2 ring-inset ring-gray-900 dark:ring-white' : ''} ${highlighted ? 'highlighted' : ''}`}
    >
      {date.getDate()}
      {/* A second type of event on the same day */}
      {filled && colors.length > 1 && <span className="absolute inset-x-1 bottom-1 h-1 rounded-full ring-1 ring-white/70" style={{ backgroundColor: colors[1] }} />}
      {!filled && colors.length > 0 && (
        <span className="mt-1 flex gap-0.5">{colors.slice(0, 3).map(c => <span key={c} className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: c }} />)}</span>
      )}
      {special.length > 0 && <span className={`absolute top-1 right-1 h-1.5 w-1.5 rounded-full ${filled ? 'bg-current' : 'bg-amber-600 dark:bg-amber-300'}`} />}

      {card && (list.length > 0 || special.length > 0) && (
        <span className={`absolute z-30 w-60 p-3 rounded-lg shadow-xl bg-gray-900 text-white text-left text-[13px] font-normal leading-snug pointer-events-none space-y-1.5 ${card.up ? 'bottom-full mb-1' : 'top-full mt-1'} ${card.left ? 'right-0' : 'left-0'}`}>
          <span className="block font-semibold">{date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}<span className="font-normal text-gray-300"> · {info.hebrewDate}</span></span>
          {list.map((e, i) => (
            <span key={i} className="flex gap-2">
              <span className="mt-1 h-2.5 w-2.5 rounded-sm shrink-0 ring-1 ring-white/40" style={{ backgroundColor: e.color }} />
              <span>{e.label}{e.detail && <span className="text-gray-300"> ({e.detail})</span>}</span>
            </span>
          ))}
          {special.map(s => <span key={s} className="block text-amber-200">{s}</span>)}
          {schoolDay && <span className="block text-gray-300">School day {schoolDay}</span>}
        </span>
      )}
    </button>
  )
}
