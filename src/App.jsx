import React, { useState, useCallback, useMemo } from 'react'
import { useCalendar } from './context/CalendarContext.jsx'
import { useAuth } from './context/AuthContext.jsx'
import AuthGate from './components/AuthGate.jsx'
import OnboardingWizard from './components/OnboardingWizard.jsx'
import SchoolCodeGate from './components/SchoolCodeGate.jsx'
import Header from './components/Header.jsx'
import Icon from './components/Icon.jsx'
import CalendarGrid from './components/CalendarGrid.jsx'
import Sidebar from './components/Sidebar.jsx'
import EventModal from './components/EventModal.jsx'
import BulkRangeModal from './components/BulkRangeModal.jsx'
import SearchModal from './components/SearchModal.jsx'
import SettingsDrawer from './components/SettingsDrawer.jsx'
import CategoryManager from './components/CategoryManager.jsx'
import ConflictPanel from './components/ConflictPanel.jsx'
import HolidaySuggestionsPanel from './components/HolidaySuggestionsPanel.jsx'
import TemplateSelector from './components/TemplateSelector.jsx'
import PDFPreviewModal from './components/PDFPreviewModal.jsx'
import CollabModal from './components/CollabModal.jsx'
import DiagnosticsModal from './components/DiagnosticsModal.jsx'
import YearPlanModal from './components/YearPlanModal.jsx'
import CalendarManagerModal from './components/CalendarManagerModal.jsx'

// Initialize error log interception as early as possible
import './utils/errorLog.js'

const VIEW_KEY = 'yayoe-view'
// The year view, with its filled boxes, is what people know; the month view is one click away
const savedView = () => { try { return localStorage.getItem(VIEW_KEY) === 'month' ? 'month' : 'year' } catch { return 'year' } }

/** This month if it is in the school year, otherwise August. */
const startingMonth = (months) => {
  const now = new Date()
  return Math.max(0, months.findIndex(m => m.year === now.getFullYear() && m.month === now.getMonth()))
}

const shortTime = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export default function App() {
  const { session, loading: authLoading, isNewUser } = useAuth()
  const { state, readOnly, academicMonths, isSharedView, cloudToast, cloudConflict, acceptCloudVersion, keepLocalVersion } = useCalendar()

  // All hooks must come before any conditional returns (Rules of Hooks)
  const [modalDate, setModalDate] = useState(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [categoriesOpen, setCategoriesOpen] = useState(false)
  const [conflictOpen, setConflictOpen] = useState(false)
  const [holidaysOpen, setHolidaysOpen] = useState(false)
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false)
  const [collabOpen, setCollabOpen] = useState(false)
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false)
  const [calendarManagerOpen, setCalendarManagerOpen] = useState(false)
  const [onboardingPreviewOpen, setOnboardingPreviewOpen] = useState(false)
  const [yearPlanOpen, setYearPlanOpen] = useState(false)
  const [highlightDates, setHighlightDates] = useState(null)
  const [view, setView] = useState(savedView)
  const [monthPick, setMonthPick] = useState(null)   // { months, index }: forgotten when the year changes
  const monthIndex = monthPick?.months === academicMonths ? monthPick.index : startingMonth(academicMonths)
  const setMonthIndex = useCallback((index) => setMonthPick({ months: academicMonths, index }), [academicMonths])

  const changeView = useCallback((next) => {
    setView(next)
    try { localStorage.setItem(VIEW_KEY, next) } catch { /* the view is simply not remembered */ }
  }, [])

  // Keyboard shortcut: Cmd+K opens search
  React.useEffect(() => {
    const handler = (e) => {
      const isMac = navigator.platform.toUpperCase().includes('MAC')
      const mod = isMac ? e.metaKey : e.ctrlKey
      if (mod && e.key === 'k') { e.preventDefault(); setSearchOpen(s => !s) }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  // A brand-new year starts with the suggestions open
  const isUnplannedYear = !!state.settings.plannedFrom && !isSharedView
    && Object.keys(state.events).length === 0 && Object.keys(state.settings.yearPlan || {}).length === 0
  React.useEffect(() => {
    if (isUnplannedYear) setYearPlanOpen(true)
  }, [isUnplannedYear])

  const handleOpenModal = useCallback((dateKey) => {
    setModalDate(dateKey)
  }, [])

  const handleJumpToDate = useCallback((dateKey, openSearch = false) => {
    if (openSearch) { setSearchOpen(true); return }
    setSearchOpen(false)
    const index = academicMonths.findIndex(m => dateKey?.startsWith(`${m.year}-${String(m.month + 1).padStart(2, '0')}`))
    if (index >= 0) setMonthIndex(index)
    setHighlightDates([dateKey])
    setTimeout(() => setHighlightDates(null), 2000)
    if (dateKey) setTimeout(() => setModalDate(dateKey), 300)
  }, [academicMonths, setMonthIndex])

  // Suggested dates: show where they fall, and keep them marked while deciding
  const showDates = useCallback((dates) => {
    const index = academicMonths.findIndex(m => dates[0]?.startsWith(`${m.year}-${String(m.month + 1).padStart(2, '0')}`))
    if (index >= 0) setMonthIndex(index)
    setHighlightDates(dates)
  }, [academicMonths, setMonthIndex])

  // Count conflicts (excluding acknowledged ones)
  const conflictCount = useMemo(() => {
    const evts = state.events || {}
    const acknowledged = new Set(state.settings.acknowledgedConflicts || [])
    return Object.entries(evts).filter(([dateKey, evs]) => {
      if (!Array.isArray(evs)) return false
      if (acknowledged.has(dateKey)) return false
      const nonRC = evs.filter(e => e.category !== 'rosh-chodesh')
      return nonRC.length > 1
    }).length
  }, [state.events, state.settings.acknowledgedConflicts])

  const isSharedUrl = new URLSearchParams(window.location.search).has('cal')
  const needsAuth = !isSharedUrl && !session

  if (authLoading) return (
    <div className="min-h-screen bg-[#1e3a5f] flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-white/30 border-t-white rounded-full animate-spin" />
    </div>
  )

  if (needsAuth) return <AuthGate />
  if (isNewUser) return <OnboardingWizard />

  return (
    <SchoolCodeGate>
    <div className="app-shell flex flex-col h-screen bg-gray-50 dark:bg-gray-900 overflow-hidden">
      {/* Header */}
      <Header
        view={view}
        onChangeView={changeView}
        onAddEvents={() => setBulkOpen(true)}
        onOpenCategories={() => setCategoriesOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenConflicts={() => setConflictOpen(true)}
        onOpenHolidays={() => setHolidaysOpen(true)}
        onPreviewPDF={() => setPdfPreviewOpen(true)}
        onOpenCollab={() => setCollabOpen(true)}
        onOpenCalendarManager={() => setCalendarManagerOpen(true)}
        conflictCount={conflictCount}
      />

      {/* Main layout */}
      <div className="app-body flex flex-1 overflow-hidden">
        {/* Calendar area */}
        <main className="flex-1 overflow-y-auto">
          <CalendarGrid
            view={view}
            monthIndex={monthIndex}
            onChangeMonth={setMonthIndex}
            onOpenMonth={(i) => { setMonthIndex(i); changeView('month') }}
            onOpenModal={handleOpenModal}
            highlightDates={highlightDates}
          />

          {/* Phone: the main actions, within reach of a thumb */}
          <nav className="no-print md:hidden fixed bottom-0 inset-x-0 bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 flex z-30 safe-area-pb">
            {[
              view === 'month' ? ['grid', 'Year', () => changeView('year')] : ['calendar', 'Month', () => changeView('month')],
              ['search', 'Search', () => setSearchOpen(true)],
              ['star', 'Holidays', () => setHolidaysOpen(true)],
              !readOnly && ['plus', 'Add dates', () => setBulkOpen(true)],
              ['file', 'PDF', () => setPdfPreviewOpen(true)],
            ].filter(Boolean).map(([icon, name, open]) => (
              <button key={name} onClick={open} className="flex-1 min-h-[58px] flex flex-col items-center justify-center gap-1 text-xs font-medium text-gray-800 dark:text-gray-100">
                <Icon name={icon} size={22} />{name}
              </button>
            ))}
          </nav>
        </main>

        {/* Suggested dates sit beside the calendar, in place of the sidebar */}
        {yearPlanOpen ? (
          <YearPlanModal onClose={() => { setYearPlanOpen(false); setHighlightDates(null) }} onShowDates={showDates} />
        ) : (
          <Sidebar
            onOpenCategories={() => setCategoriesOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenHolidays={() => setHolidaysOpen(true)}
            onOpenYearPlan={() => setYearPlanOpen(true)}
          />
        )}
      </div>

      {/* ── Modals & Panels ── */}

      {modalDate && (
        <EventModal
          dateKey={modalDate}
          onClose={() => setModalDate(null)}
        />
      )}

      {bulkOpen && (
        <BulkRangeModal onClose={() => setBulkOpen(false)} />
      )}

      <SearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        onJumpToDate={handleJumpToDate}
      />

      <SettingsDrawer
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onOpenYearPlan={() => { setSettingsOpen(false); setYearPlanOpen(true) }}
        onOpenCategories={() => { setSettingsOpen(false); setCategoriesOpen(true) }}
        onOpenTemplates={() => { setSettingsOpen(false); setTemplatesOpen(true) }}
        onOpenDiagnostics={() => { setSettingsOpen(false); setDiagnosticsOpen(true) }}
        onPreviewOnboarding={() => { setSettingsOpen(false); setOnboardingPreviewOpen(true) }}
      />

      {categoriesOpen && (
        <CategoryManager onClose={() => setCategoriesOpen(false)} />
      )}

      <ConflictPanel
        isOpen={conflictOpen}
        onClose={() => setConflictOpen(false)}
        onJumpToDate={handleJumpToDate}
      />

      <HolidaySuggestionsPanel
        isOpen={holidaysOpen}
        onClose={() => setHolidaysOpen(false)}
        onOpenModal={handleOpenModal}
      />

      {templatesOpen && (
        <TemplateSelector onClose={() => setTemplatesOpen(false)} />
      )}

      {pdfPreviewOpen && (
        <PDFPreviewModal
          onClose={() => setPdfPreviewOpen(false)}
        />
      )}

      {collabOpen && (
        <CollabModal onClose={() => setCollabOpen(false)} />
      )}

      {diagnosticsOpen && (
        <DiagnosticsModal onClose={() => setDiagnosticsOpen(false)} />
      )}

      {calendarManagerOpen && (
        <CalendarManagerModal onClose={() => setCalendarManagerOpen(false)} />
      )}

      {onboardingPreviewOpen && (
        <OnboardingWizard preview onClose={() => setOnboardingPreviewOpen(false)} />
      )}

      {/* ── Cloud sync banners ── */}
      {cloudToast === 'synced' && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-emerald-700 text-white text-sm font-medium px-5 py-2.5 rounded-full shadow-xl flex items-center gap-2 pointer-events-none">
          <Icon name="cloud" /> Synced from cloud
        </div>
      )}
      {cloudToast === 'error' && (
        <div role="alert" className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-red-700 text-white rounded-2xl shadow-2xl px-5 py-4 flex items-center gap-4 max-w-md w-[calc(100%-2rem)]">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold">Couldn't reach the cloud</p>
            <p className="text-xs mt-0.5">This may not be your latest calendar, and changes are not being saved. Check your internet connection, then try again.</p>
          </div>
          <button
            onClick={() => window.location.reload()}
            className="shrink-0 px-3 py-1.5 bg-white text-red-700 text-xs font-bold rounded-lg"
          >
            Try again
          </button>
        </div>
      )}
      {cloudToast === 'newer' && cloudConflict && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-2xl shadow-2xl px-5 py-4 flex items-center gap-4 max-w-md w-[calc(100%-2rem)]">
          <Icon name="cloud" size={28} className="text-gray-700 dark:text-gray-200" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-gray-800 dark:text-gray-100">The cloud has a different copy</p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Cloud: saved {shortTime(cloudConflict.cloudUpdatedAt)}. This device: {shortTime(cloudConflict.savedAt)}.{' '}
              {cloudConflict.dates.length > 0
                ? `${cloudConflict.dates.length} ${cloudConflict.dates.length === 1 ? 'date is' : 'dates are'} different${cloudConflict.other ? ', plus some settings' : ''}.`
                : 'The events are the same, but some settings are different.'}{' '}
              Whichever you pick replaces the other.
            </p>
          </div>
          <div className="flex flex-col gap-1.5 shrink-0">
            <button
              onClick={acceptCloudVersion}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition"
            >
              Use cloud copy
            </button>
            <button
              onClick={keepLocalVersion}
              className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-600 dark:text-gray-300 text-xs rounded-lg transition"
            >
              Keep this copy
            </button>
          </div>
        </div>
      )}
    </div>
    </SchoolCodeGate>
  )
}
