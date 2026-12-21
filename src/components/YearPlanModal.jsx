import React, { useEffect, useMemo, useState } from 'react'
import { useCalendar } from '../context/CalendarContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { loadPlanSource } from '../utils/nextYear.js'
import { planNextYear, rescheduleDates } from '../utils/planNextYear.js'
import { countSchoolDays } from '../utils/schoolDays.js'
import { parseDateKey } from '../utils/dateUtils.js'
import Icon from './Icon.jsx'

const fmt = (dk) => parseDateKey(dk).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const span = (dates) => (dates.length > 1 ? `${fmt(dates[0])} – ${fmt(dates.at(-1))}` : fmt(dates[0]))
const inputCls = 'border border-gray-300 dark:border-gray-600 rounded-lg px-2 py-1.5 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 dark:[color-scheme:dark]'

/** Reviews events suggested from last year's calendar. Choices are kept in
 *  settings.yearPlan, so the review can be finished later or on another computer.
 *  It sits beside the calendar (a sheet on phones) and can shrink to a small button. */
export default function YearPlanModal({ onClose, onShowDates }) {
  const { state, dispatch, readOnly } = useCalendar()
  const { session } = useAuth()
  const { settings, categories, events } = state
  const userId = session?.user?.id ?? null
  const [source, setSource] = useState(undefined) // undefined = loading, null = none, 'error'
  const [editingId, setEditingId] = useState(null)
  const [small, setSmall] = useState(false)
  const [shownId, setShownId] = useState(null)

  useEffect(() => {
    let live = true
    loadPlanSource(settings, userId)
      .then(s => { if (live) setSource(s) })
      .catch(() => { if (live) setSource('error') })
    return () => { live = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const plan = useMemo(() => (source && source !== 'error' ? planNextYear(source) : null), [source])
  const choices = useMemo(() => settings.yearPlan || {}, [settings.yearPlan])

  const items = useMemo(() => (plan?.items || []).map(item => {
    const c = choices[item.id] || {}
    return {
      ...item,
      dates: c.from ? rescheduleDates(item, c.from, c.to) : item.dates,
      event: c.label ? { ...item.event, label: c.label } : item.event,
      status: c.status || (item.note ? 'undecided' : 'accept'),
    }
  }), [plan, choices])

  const firstDay = settings.firstDayOfSchool || plan?.firstDayOfSchool || ''
  const lastDay = settings.lastDayOfSchool || plan?.lastDayOfSchool || ''

  const studentDays = useMemo(() => {
    const merged = { ...events }
    items.filter(i => i.status === 'accept' || i.status === 'undecided').forEach(i => {
      i.dates.forEach(dk => { merged[dk] = [...(merged[dk] || []), i.event] })
    })
    return countSchoolDays(firstDay, lastDay, merged)?.student
  }, [items, events, firstDay, lastDay])
  const studentDaysBefore = plan && countSchoolDays(source.settings.firstDayOfSchool, source.settings.lastDayOfSchool, source.events)?.student

  const updateSettings = (changes) => { if (!readOnly) dispatch({ type: 'UPDATE_SETTINGS', settings: changes }) }
  const choose = (id, change) => updateSettings({ yearPlan: { ...choices, [id]: { ...choices[id], ...change } } })

  const undecided = items.filter(i => i.status === 'undecided')
  const accepted = items.filter(i => i.status === 'accept')
  const added = items.filter(i => i.status === 'added')
  // Anything with a note stays at the top until it's added, so rows don't jump when answered
  const flagged = items.filter(i => i.note && i.status !== 'added')
  const routine = items.filter(i => !i.note && i.status !== 'added')

  const handleAdd = () => {
    if (readOnly || accepted.length === 0) return
    // Import first: its undo step then restores these choices as well
    dispatch({
      type: 'IMPORT_EVENTS',
      items: accepted.flatMap(i => i.dates.map(dateKey => ({ dateKey, event: { ...i.event } }))),
    })
    const marked = Object.fromEntries(accepted.map(i => [i.id, { ...choices[i.id], status: 'added' }]))
    updateSettings({ yearPlan: { ...choices, ...marked }, firstDayOfSchool: firstDay, lastDayOfSchool: lastDay })
    if (undecided.length === 0) onClose()
  }

  const colorOf = (id) => categories.find(c => c.id === id)?.color || '#64748b'

  const renderRow = (item) => (
    <PlanRow
      key={item.id}
      item={item}
      color={item.event.color || colorOf(item.event.category)}
      editing={editingId === item.id}
      onAccept={() => choose(item.id, { status: 'accept' })}
      onSkip={() => { setEditingId(null); choose(item.id, { status: 'skip' }) }}
      onEdit={() => setEditingId(editingId === item.id ? null : item.id)}
      onSaveEdit={(change) => { choose(item.id, { ...change, status: 'accept' }); setEditingId(null) }}
      shown={shownId === item.id}
      onShow={() => {
        setShownId(item.id)
        onShowDates(item.dates)
        if (window.matchMedia('(max-width: 767px)').matches) setSmall(true) // a phone has no room for both
      }}
    />
  )

  const title = `Plan ${settings.academicYear.replace('-', '–')}`

  if (small) return (
    <button
      onClick={() => setSmall(false)}
      className="no-print fixed z-40 right-4 bottom-20 md:bottom-6 flex items-center gap-2 pl-4 pr-3 py-3 rounded-full bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold shadow-xl"
    >
      {title}{undecided.length > 0 && <span className="font-normal">· {undecided.length} to check</span>}
      <Icon name="right" className="-rotate-90" />
    </button>
  )

  return (
    <aside
      aria-labelledby="year-plan-title"
      className="no-print fixed z-40 inset-x-0 bottom-0 h-[78vh] rounded-t-2xl shadow-2xl border-t md:static md:z-auto md:h-auto md:w-[22rem] lg:w-[28rem] md:shrink-0 md:rounded-none md:shadow-none md:border-t-0 md:border-l border-gray-200 dark:border-gray-700 flex flex-col bg-white dark:bg-gray-900 overflow-hidden text-gray-900 dark:text-gray-100"
    >
        <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-700 flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2 id="year-plan-title" className="font-bold text-lg">{title}</h2>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {plan ? 'Suggested from last year’s calendar. Nothing is added until you press the button below. Click a date to see it on the calendar.' : 'Suggested from last year’s calendar.'}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button onClick={() => setSmall(true)} title="Make this small to see the calendar" className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800">
              <Icon name="down" />Shrink
            </button>
            <button onClick={onClose} aria-label="Close" className="px-2 text-2xl leading-none text-gray-500 hover:text-gray-900 dark:hover:text-white">×</button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {source === undefined && <p className="text-sm py-8 text-center">Loading last year’s calendar…</p>}
          {source === null && <p className="text-sm py-8 text-center">Last year’s calendar wasn’t found on this device or in your account.</p>}
          {source === 'error' && <p className="text-sm py-8 text-center">Last year’s calendar couldn’t be loaded. Check your internet connection, then close this and try again.</p>}

          {plan && (
            <>
              <div className="flex flex-wrap items-end gap-4 pb-4 mb-4 border-b border-gray-200 dark:border-gray-700">
                <label className="text-xs font-semibold">First day, including staff days
                  <input type="date" value={firstDay} disabled={readOnly} onChange={e => updateSettings({ firstDayOfSchool: e.target.value })} className={`${inputCls} block mt-1 font-normal`} />
                </label>
                <label className="text-xs font-semibold">Last day of school
                  <input type="date" value={lastDay} disabled={readOnly} onChange={e => updateSettings({ lastDayOfSchool: e.target.value })} className={`${inputCls} block mt-1 font-normal`} />
                </label>
                {studentDays != null && (
                  <p className="text-sm"><strong className="text-lg">{studentDays}</strong> student days{studentDaysBefore != null && <span className="text-gray-600 dark:text-gray-400"> (last year: {studentDaysBefore})</span>}</p>
                )}
              </div>

              {flagged.length > 0 && (
                <section className="mb-6">
                  <h3 className="font-bold text-sm mb-2">Please check{undecided.length > 0 ? ` (${undecided.length} left)` : ''}</h3>
                  <ul className="divide-y divide-gray-200 dark:divide-gray-700">{flagged.map(renderRow)}</ul>
                </section>
              )}
              {routine.length > 0 && (
                <section>
                  <h3 className="font-bold text-sm mb-2">Straightforward ({routine.length})</h3>
                  <ul className="divide-y divide-gray-200 dark:divide-gray-700">{routine.map(renderRow)}</ul>
                </section>
              )}
              {added.length > 0 && (
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-4">
                  {added.length} already added to the calendar.{flagged.length + routine.length === 0 && ' You’re all done.'}
                </p>
              )}
            </>
          )}
        </div>

        {plan && !readOnly && (
          <div className="px-5 py-3 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between gap-4 shrink-0">
            <p className="text-xs text-gray-600 dark:text-gray-400">
              {undecided.length > 0 ? `${undecided.length} still to check. You can add those later.` : 'Your choices are saved as you go.'}
            </p>
            <button
              onClick={handleAdd}
              disabled={accepted.length === 0}
              className="shrink-0 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold disabled:opacity-40"
            >
              Add {accepted.length} to calendar
            </button>
          </div>
        )}
    </aside>
  )
}

function PlanRow({ item, color, editing, onAccept, onSkip, onEdit, onSaveEdit, shown, onShow }) {
  const skipped = item.status === 'skip'
  const btn = (active) => `px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${active
    ? 'bg-blue-700 border-blue-700 text-white'
    : 'border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-800'}`

  return (
    <li className={`py-3 ${shown ? 'bg-blue-50 dark:bg-blue-950/40 -mx-2 px-2 rounded-lg' : ''}`}>
      <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4">
        <div className={`flex-1 min-w-0 ${skipped ? 'opacity-50' : ''}`}>
          <p className="text-sm font-semibold flex items-baseline gap-2">
            <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: color }} />
            <span className={skipped ? 'line-through' : ''}>{item.event.label}</span>
          </p>
          <p className="text-sm ml-[18px]">
            <button onClick={onShow} title="See it on the calendar" className="font-bold text-blue-800 dark:text-blue-300 underline decoration-dotted underline-offset-2 hover:decoration-solid">{span(item.dates)}</button>
            <span className="text-gray-600 dark:text-gray-400"> · was {span(item.fromDates)}</span>
          </p>
          <p className="text-xs ml-[18px] mt-0.5 text-gray-600 dark:text-gray-400">{item.reason}</p>
          {item.note && <p className="text-xs ml-[18px] mt-1 font-medium text-amber-800 dark:text-amber-300">{item.note}</p>}
        </div>
        <div className="flex gap-1.5 shrink-0 ml-[18px] sm:ml-0">
          <button onClick={onAccept} aria-pressed={item.status === 'accept'} className={btn(item.status === 'accept')}>Accept</button>
          <button onClick={onEdit} aria-expanded={editing} className={btn(false)}>Change</button>
          <button onClick={onSkip} aria-pressed={skipped} className={btn(skipped)}>Skip</button>
        </div>
      </div>
      {editing && <PlanEditor item={item} onSave={onSaveEdit} />}
    </li>
  )
}

function PlanEditor({ item, onSave }) {
  const [label, setLabel] = useState(item.event.label)
  const [from, setFrom] = useState(item.dates[0])
  const [to, setTo] = useState(item.dates.at(-1))
  const dates = from && to && to >= from ? rescheduleDates(item, from, to) : []
  const valid = label.trim() && dates.length > 0 && dates.length <= 60

  return (
    <div className="ml-[18px] mt-3 p-3 rounded-xl bg-gray-100 dark:bg-gray-800 flex flex-wrap items-end gap-3">
      <label className="text-xs font-semibold flex-1 min-w-[180px]">Name
        <input value={label} onChange={e => setLabel(e.target.value)} className={`${inputCls} block w-full mt-1 font-normal`} />
      </label>
      <label className="text-xs font-semibold">First day
        <input type="date" value={from} onChange={e => { setFrom(e.target.value); if (to < e.target.value || item.dates.length === 1) setTo(e.target.value) }} className={`${inputCls} block mt-1 font-normal`} />
      </label>
      <label className="text-xs font-semibold">Last day
        <input type="date" value={to} min={from} onChange={e => setTo(e.target.value)} className={`${inputCls} block mt-1 font-normal`} />
      </label>
      <button onClick={() => onSave({ label: label.trim(), from, to })} disabled={!valid} className="px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold disabled:opacity-40">Save change</button>
    </div>
  )
}
