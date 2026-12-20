import React, { useRef, useState } from 'react'
import { useCalendar } from '../context/CalendarContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { generateShareUrl, copyToClipboard } from '../utils/shareUrl.js'
import { exportPPTX } from '../utils/exportPPTX.js'
import { exportICS } from '../utils/exportICS.js'
import { exportCSV } from '../utils/exportCSV.js'
import { parseCSV } from '../utils/importCSV.js'
import Icon from './Icon.jsx'
import Menu, { MenuHeading, MenuItem } from './Menu.jsx'

const barButton = 'h-10 flex items-center justify-center gap-2 rounded-lg px-2.5 text-sm font-medium text-white bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:hover:bg-white/10 transition whitespace-nowrap'

export default function Header({
  view,
  onChangeView,
  onAddEvents,
  onOpenSettings,
  onOpenSearch,
  onOpenConflicts,
  onOpenHolidays,
  onOpenCategories,
  onPreviewPDF,
  onOpenCollab,
  onOpenCalendarManager,
  conflictCount = 0,
}) {
  const { state, dispatch, readOnly, isSharedView, canUndo, canRedo } = useCalendar()
  const { settings, schoolInfo, events, categories } = state
  const { session, signOut } = useAuth()
  const [exporting, setExporting] = useState(false)
  const [toast, setToast] = useState(null)
  const importInputRef = useRef(null)

  const say = (message) => {
    setToast(message)
    setTimeout(() => setToast(null), 3500)
  }

  const handleImportFile = (e) => {
    const file = e.target.files?.[0]
    if (!file || readOnly) return
    e.target.value = ''
    const reader = new FileReader()
    reader.onload = (ev) => {
      const { events: items, errors } = parseCSV(ev.target.result, categories)
      if (items.length > 0) dispatch({ type: 'IMPORT_EVENTS', items })
      say(items.length > 0
        ? `Imported ${items.length} event${items.length > 1 ? 's' : ''}${errors.length > 0 ? ` (${errors.length} skipped)` : ''}`
        : `Nothing imported${errors.length > 0 ? ': ' + errors[0] : ''}`)
    }
    reader.readAsText(file)
  }

  const handleShare = async () => {
    const url = generateShareUrl({ events, categories, schoolInfo, settings })
    if (!url) { say('This calendar has too much in it for a link. Send a PDF instead.'); return }
    await copyToClipboard(url)
    say('Link copied. Anyone with it can view this calendar.')
  }

  const run = (job) => async () => {
    setExporting(true)
    try {
      await job()
    } catch (err) {
      console.error('Export error:', err)
      alert('Export failed: ' + err.message)
    }
    setExporting(false)
  }

  const saveBackup = () => {
    const json = JSON.stringify({ events, categories, schoolInfo, settings }, null, 2)
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const a = document.createElement('a'); a.href = url; a.download = 'yayoe-backup.json'; a.click()
    URL.revokeObjectURL(url)
  }

  const otherSpelling = settings.shabbatLabel === 'Shabbos' ? 'Shabbat' : 'Shabbos'

  return (
    <header
      id="app-header"
      className="relative z-40 flex items-center gap-2 px-3 md:px-4 py-2 text-white shadow-md"
      style={{ backgroundColor: 'var(--color-primary)' }}
    >
      {/* School */}
      <div className="flex items-center gap-3 flex-1 min-w-0">
        {schoolInfo.logo && (
          <img src={schoolInfo.logo} alt="" className="h-10 w-10 rounded-lg object-contain bg-white p-0.5 shrink-0" />
        )}
        <div className="min-w-0">
          <h1 className="font-bold text-sm md:text-base leading-tight line-clamp-2 md:line-clamp-1">{schoolInfo.name || 'School Calendar'}</h1>
          <p className="text-xs whitespace-nowrap" style={{ color: 'var(--color-header-sub)' }}>
            {settings.academicYear}{settings.hebrewYear ? ` · ${settings.hebrewYear}` : ''}
          </p>
        </div>
      </div>

      {(isSharedView || settings.locked) && (
        <div className="flex items-center gap-1.5 bg-amber-200 text-amber-950 text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap">
          <Icon name={isSharedView ? 'eye' : 'lock'} size={14} />
          <span className="hidden sm:inline">{isSharedView ? 'View only' : 'Locked'}</span>
        </div>
      )}

      <div className="hidden md:flex rounded-lg bg-white/10 p-1" role="group" aria-label="Calendar view">
        {[['month', 'Month'], ['year', 'Year']].map(([id, name]) => (
          <button
            key={id} onClick={() => onChangeView(id)} aria-pressed={view === id}
            className={`h-8 px-3 rounded-md text-sm font-semibold transition ${view === id ? 'bg-white text-gray-900' : 'text-white hover:bg-white/10'}`}
          >{name}</button>
        ))}
      </div>

      <button onClick={onOpenSearch} aria-label="Search events" title="Search events (⌘K)" className={`${barButton} hidden md:flex`}>
        <Icon name="search" /><span className="hidden xl:inline">Search</span>
      </button>

      {conflictCount > 0 && (
        <button onClick={onOpenConflicts} title="Days with more than one event" className={`${barButton} !bg-amber-200 !text-amber-950 hover:!bg-amber-100`}>
          <Icon name="alert" />{conflictCount}<span className="hidden xl:inline">to check</span>
        </button>
      )}

      {!readOnly && (
        <div className="hidden md:flex gap-1">
          <button onClick={() => dispatch({ type: 'UNDO' })} disabled={!canUndo} aria-label="Undo" title="Undo (⌘Z)" className={barButton}><Icon name="undo" /></button>
          <button onClick={() => dispatch({ type: 'REDO' })} disabled={!canRedo} aria-label="Redo" title="Redo (⇧⌘Z)" className={barButton}><Icon name="redo" /></button>
        </div>
      )}

      {!readOnly && (
        <button onClick={onAddEvents} className={`${barButton} hidden md:flex`} aria-label="Add dates" title="Add an event to one or more days">
          <Icon name="plus" /><span className="hidden lg:inline">Add dates</span>
        </button>
      )}

      <button
        onClick={onPreviewPDF}
        className="hidden md:flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-bold hover:brightness-105 transition whitespace-nowrap"
        style={{ backgroundColor: 'var(--color-accent)', color: 'var(--color-text-on-accent)' }}
      >
        <Icon name="file" />Make PDF
      </button>

      <input ref={importInputRef} type="file" accept=".csv,.txt" className="hidden" onChange={handleImportFile} />
      <Menu icon="download" label="Export" title="Export and import" className={`${barButton} ${exporting ? 'animate-pulse' : ''}`}>
        <MenuItem icon="file" onClick={onPreviewPDF}>PDF to print or send</MenuItem>
        <MenuItem icon="layers" onClick={run(() => exportPPTX(state))}>PowerPoint</MenuItem>
        <MenuItem icon="table" onClick={run(() => exportCSV(events, categories, schoolInfo.name))}>Spreadsheet (CSV)</MenuItem>
        <MenuItem icon="file" onClick={() => setTimeout(() => window.print(), 100)}>Print this screen</MenuItem>
        <MenuHeading>For phone and computer calendars</MenuHeading>
        <MenuItem icon="calendar" onClick={run(() => exportICS(events, categories, 'all', schoolInfo.name))}>All events</MenuItem>
        <MenuItem icon="calendar" onClick={run(() => exportICS(events, categories, 'no-school', schoolInfo.name))}>No-school days only</MenuItem>
        <MenuHeading>Backup and import</MenuHeading>
        <MenuItem icon="save" onClick={saveBackup}>Save a backup file</MenuItem>
        {!readOnly && <MenuItem icon="upload" onClick={() => importInputRef.current?.click()}>Import a spreadsheet</MenuItem>}
        {!readOnly && <MenuItem icon="table" href={`${import.meta.env.BASE_URL}event-import-template.csv`} download="yayoe-event-template.csv">Blank spreadsheet to fill in</MenuItem>}
      </Menu>

      <Menu icon="more" title="More" className={barButton} width="w-72">
        <MenuItem icon="calendar" onClick={onOpenCalendarManager}>My calendars</MenuItem>
        <MenuItem icon="star" onClick={onOpenHolidays}>Holiday suggestions</MenuItem>
        <MenuItem icon="palette" onClick={onOpenCategories}>Event types and colors</MenuItem>
        <MenuHeading>Sharing</MenuHeading>
        <MenuItem icon="link" onClick={handleShare}>Copy a view-only link</MenuItem>
        <MenuItem icon="users" onClick={onOpenCollab}>Work on it together</MenuItem>
        {!isSharedView && (
          <MenuItem icon={settings.locked ? 'unlock' : 'lock'} onClick={() => dispatch({ type: 'UPDATE_SETTINGS', settings: { locked: !settings.locked } })}>
            {settings.locked ? 'Unlock the calendar' : 'Lock against changes'}
          </MenuItem>
        )}
        <MenuHeading>Options</MenuHeading>
        {!readOnly && <MenuItem icon="redo" onClick={() => dispatch({ type: 'UPDATE_SETTINGS', settings: { shabbatLabel: otherSpelling } })}>Change to “{otherSpelling}” spelling</MenuItem>}
        <MenuItem icon="settings" onClick={onOpenSettings}>Settings</MenuItem>
        {session && (
          <>
            <MenuHeading><span className="block truncate">Signed in as {session.user.email}</span></MenuHeading>
            <MenuItem icon="logout" onClick={signOut}>Log out</MenuItem>
          </>
        )}
      </Menu>

      <button onClick={onOpenSettings} aria-label="Settings" title="Settings" className={`${barButton} hidden md:flex`}><Icon name="settings" /></button>

      {toast && (
        <div role="status" className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-sm px-4 py-2.5 rounded-xl shadow-xl z-50 pointer-events-none">
          {toast}
        </div>
      )}
    </header>
  )
}
