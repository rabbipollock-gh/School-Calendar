import React, { createContext, useContext, useReducer, useEffect, useCallback, useState, useMemo, useRef } from 'react'
import { getAcademicMonths } from '../utils/academicMonths.js'
import { DEFAULT_CATEGORIES } from '../data/defaultCategories.js'
import { DEFAULT_EVENTS, YAYOE_EVENTS } from '../data/defaultEvents.js'
import { nanoid } from '../utils/nanoid.js'
import { getSharedState } from '../utils/shareUrl.js'
import { getSchoolCode } from '../utils/schoolCode.js'
import { getTheme, applyThemeToCss } from '../utils/themeUtils.js'
import { loadFromCloud, saveToCloud, loadAllCalendarsFromCloud, debounce } from '../lib/supabaseSync.js'
import { upsertCalendarEntry, adoptExistingCalendarIfNeeded, seedIndexFromCloud } from '../utils/calendarManager.js'
import { useAuth } from './AuthContext.jsx'
import { logger } from '../utils/logger.js'
import { compareCalendars, planSync } from '../utils/syncCompare.js'
import { countSchoolDays } from '../utils/schoolDays.js'
import { incrementDispatch } from '../utils/sessionMetrics.js'

function getStorageKey() {
  return `yayoe-calendar-v1-${getSchoolCode() || 'default'}`
}

// ── Default school info ───────────────────────────────────────────────────
export const DEFAULT_SCHOOL_HOURS = {
  rows: [
    { id: 'sh-1', color: 'green',  label: 'Preschool',   time: '8:15 AM – 3:30 PM',  note: '' },
    { id: 'sh-2', color: 'navy',   label: 'Yesod – 4th', time: '8:15 AM – 3:45 PM',  note: '' },
    { id: 'sh-3', color: 'blue',   label: '5th – 8th',   time: '8:15 AM – 4:30 PM',  note: '' },
    { id: 'sh-4', color: 'gold',   label: 'Friday',      time: '8:15 AM – 1:00 PM',  note: 'All Grades' },
    { id: 'sh-5', color: 'purple', label: 'Sunday',      time: '9:00 AM – 12:00 PM', note: 'Boys 3–8' },
  ],
  footnote: 'No Preschool on Kodesh Only Days',
}

const EMPTY_SCHOOL_HOURS = { rows: [], footnote: '' }

const DEFAULT_SCHOOL_INFO = {
  name: 'Yeshiva Aharon Yaakov Ohr Eliyahu',
  address: '241 S. Detroit St., Los Angeles, CA 90036',
  phone: '323-556-6900',
  fax: '323-556-6901',
  email: '',
  website: 'www.yayoe.org',
  logo: null,
  bannerImage: null,
  hours: 'Boys: 8:30 AM – 4:00 PM\nGirls: 8:30 AM – 3:30 PM\nFriday: 8:30 AM – 1:30 PM',
  schoolHours: DEFAULT_SCHOOL_HOURS,
  otherInfo: '',
}

const DEFAULT_SETTINGS = {
  shabbatLabel: 'Shabbat',
  shabbatHighlight: true,
  theme: 'navy-gold',
  customPrimary: null,
  customAccent: null,
  academicYear: '2026-2027',
  hebrewYear: '5787',
  calendarTitle: '',        // custom title override (empty = use school name)
  showHebrewYear: true,     // show Hebrew year in PDF headers
  hebrewHolidayToggles: {}, // { groupId: false } to disable; absent = enabled
  hebrewHolidayIcons: {},   // { groupId: '🎯' } to override default icon
  locked: false,
  draftWatermark: false,
  monthNotes: {},
  template: 'classic',
  cellStyle: 'dots',        // 'dots' | 'filled'
  eventsPanel: 'inline',    // 'inline' | 'bottom'
  logoShape: 'circle',      // 'circle' | 'rounded' | 'square'
  sidebarBlocks: [
    { id: 'hours',     label: 'School Hours',      visible: true },
    { id: 'legend',    label: 'Event Legend',       visible: true },
    { id: 'otherInfo', label: 'Other Information',  visible: true },
    { id: 'contact',   label: 'Contact Info',       visible: true },
  ],
  firstDayOfSchool: '',     // YYYY-MM-DD
  lastDayOfSchool:  '',     // YYYY-MM-DD
  showSchoolDayNumbers: false,
  pre1Label: 'Yesod',       // customizable label for Pre-1 grade (default: Yesod)
}

// ── ID normalizer for default events ────────────────────────────────────
function normalizeEvents(rawEvents) {
  const normalized = {}
  Object.entries(rawEvents).forEach(([dateKey, evs]) => {
    normalized[dateKey] = evs.map(ev => ({
      ...ev,
      id: ev.id && !ev.id.startsWith('ev-undefined') ? ev.id : 'ev-' + nanoid(),
    }))
  })
  return normalized
}

// ── Build initial state ───────────────────────────────────────────────────
function buildInitialState() {
  // YAYOE gets its pre-loaded events; every other school starts blank
  const isYayoe = (getSchoolCode() || '').toLowerCase().includes('yayoe')
  const sourceEvents = isYayoe ? YAYOE_EVENTS : DEFAULT_EVENTS
  const events = normalizeEvents(sourceEvents)
  const schoolInfo = isYayoe ? DEFAULT_SCHOOL_INFO : {
    name: '', address: '', phone: '', fax: '', email: '', website: '', logo: null, bannerImage: null, hours: '', schoolHours: EMPTY_SCHOOL_HOURS, otherInfo: '',
  }
  return {
    events,
    categories: DEFAULT_CATEGORIES,
    schoolInfo,
    settings: DEFAULT_SETTINGS,
    hebrewEventToggles: {},
    undoPast: [],
    undoFuture: [],
  }
}

// ── Load from localStorage ───────────────────────────────────────────────
function loadFromStorage() {
  try {
    const raw = localStorage.getItem(getStorageKey())
    if (raw) return JSON.parse(raw)
  } catch {}
  return null
}

// Strip legacy Rosh Chodesh events and remap old early-dismissal category ids
const EARLY_LEGACY_IDS = new Set(['early-130', 'early-1200', 'early-1130'])
const EARLY_DISMISSAL_DEFAULT = { id: 'early-dismissal', name: 'Early Dismissal', color: '#D68910', icon: '🕐', visible: true, deletable: true }

// Migrate old pastel category colors to new saturated versions
const CATEGORY_COLOR_UPGRADES = {
  'no-school':       { from: '#F4A261', to: '#C0392B' },
  'early-dismissal': { from: '#A8E6CF', to: '#D68910' },
  'staff':           { from: '#FFD3A5', to: '#7D3C98' },
  'school-event':    { from: '#A8D8EA', to: '#1A7ABF' },
  'chanukah':        { from: '#FFF0A0', to: '#C7960A' },
  'hebrew-only':     { from: '#D4EAFF', to: '#148F77' },
}

function migrateSchoolHoursString(hoursStr) {
  const lines = (hoursStr || '').split('\n').filter(l => l.trim())
  return {
    rows: lines.map((line, i) => {
      const colonIdx = line.indexOf(':')
      const label = (colonIdx > 0 ? line.slice(0, colonIdx) : line).replace(/\*\*/g, '').trim()
      const time  = colonIdx > 0 ? line.slice(colonIdx + 1).trim() : ''
      return { id: `mig-${i}`, color: 'navy', label, time, note: '' }
    }),
    footnote: '',
  }
}

function migrateState(state) {
  if (!state?.events) return state
  const cleanEvents = {}
  Object.entries(state.events).forEach(([dk, evs]) => {
    const filtered = (evs || [])
      .filter(e => e.category !== 'rosh-chodesh')
      .map(e => EARLY_LEGACY_IDS.has(e.category) ? { ...e, category: 'early-dismissal' } : e)
    if (filtered.length > 0) cleanEvents[dk] = filtered
  })
  const result = { ...state, events: cleanEvents }
  if (Array.isArray(state.categories)) {
    const filtered = state.categories.filter(c => !EARLY_LEGACY_IDS.has(c.id))
    // Inject early-dismissal after no-school if it was removed by migration
    if (!filtered.some(c => c.id === 'early-dismissal')) {
      const noSchoolIdx = filtered.findIndex(c => c.id === 'no-school')
      filtered.splice(noSchoolIdx >= 0 ? noSchoolIdx + 1 : 1, 0, EARLY_DISMISSAL_DEFAULT)
    }
    // Upgrade old pastel colors to new saturated versions
    result.categories = filtered.map(cat => {
      const upgrade = CATEGORY_COLOR_UPGRADES[cat.id]
      if (upgrade && cat.color?.toLowerCase() === upgrade.from.toLowerCase()) {
        return { ...cat, color: upgrade.to }
      }
      return cat
    })
  }
  // Migrate schoolHours string → structured object
  if (result.schoolInfo) {
    const si = result.schoolInfo
    if (!si.schoolHours || typeof si.schoolHours !== 'object' || !Array.isArray(si.schoolHours.rows)) {
      const isYayoe = (getSchoolCode() || '').toLowerCase().includes('yayoe')
      result.schoolInfo = {
        ...si,
        schoolHours: isYayoe ? DEFAULT_SCHOOL_HOURS : (
          typeof si.hours === 'string' && si.hours.trim()
            ? migrateSchoolHoursString(si.hours)
            : EMPTY_SCHOOL_HOURS
        ),
      }
    }
  }
  return result
}

/** Turn saved data (browser, cloud or share link) into a complete, current state. */
function hydrateState(saved) {
  const migrated = migrateState(saved)
  return {
    ...buildInitialState(), ...migrated,
    // Deep-merge settings so new fields from DEFAULT_SETTINGS survive version upgrades
    settings: { ...DEFAULT_SETTINGS, ...migrated?.settings },
    undoPast: [], undoFuture: [],
  }
}

function saveToStorage(state) {
  const { undoPast, undoFuture, ...toSave } = state
  try {
    localStorage.setItem(getStorageKey(), JSON.stringify(toSave))
    upsertCalendarEntry(getSchoolCode() || 'default', {
      name: toSave.schoolInfo?.name || 'My Calendar',
      academicYear: toSave.settings?.academicYear || '',
    })
  } catch (e) {
    if (e?.name === 'QuotaExceededError' || e?.code === 22) {
      // Storage full — likely due to large logo. Save without logo as fallback.
      try {
        const withoutLogo = { ...toSave, schoolInfo: { ...toSave.schoolInfo, logo: null, bannerImage: null } }
        localStorage.setItem(getStorageKey(), JSON.stringify(withoutLogo))
        console.warn('[Storage] localStorage quota exceeded — logo/banner stripped from local save. Cloud sync will preserve them.')
      } catch {}
    }
  }
}

// ── Reducer ───────────────────────────────────────────────────────────────
const MAX_UNDO = 20

function snapshot(state) {
  return { events: state.events, categories: state.categories, settings: state.settings, schoolInfo: state.schoolInfo }
}

function pushUndo(state) {
  return {
    undoPast: [...state.undoPast.slice(-MAX_UNDO + 1), snapshot(state)],
    undoFuture: [],
  }
}

function reducer(state, action) {
  incrementDispatch()
  if (action.type === 'UNDO') {
    if (state.undoPast.length === 0) return state
    const prev = state.undoPast[state.undoPast.length - 1]
    return {
      ...state,
      ...prev,
      undoPast: state.undoPast.slice(0, -1),
      undoFuture: [snapshot(state), ...state.undoFuture],
    }
  }
  if (action.type === 'REDO') {
    if (state.undoFuture.length === 0) return state
    const next = state.undoFuture[0]
    return {
      ...state,
      ...next,
      undoPast: [...state.undoPast, snapshot(state)],
      undoFuture: state.undoFuture.slice(1),
    }
  }

  switch (action.type) {
    case 'ADD_EVENT': {
      const { dateKey, event } = action
      const existing = state.events[dateKey] || []
      return {
        ...state,
        ...pushUndo(state),
        events: {
          ...state.events,
          [dateKey]: [...existing, { ...event, id: event.id || 'ev-' + nanoid() }],
        },
      }
    }

    case 'EDIT_EVENT': {
      const { dateKey, eventId, changes } = action
      return {
        ...state,
        ...pushUndo(state),
        events: {
          ...state.events,
          [dateKey]: (state.events[dateKey] || []).map(e =>
            e.id === eventId ? { ...e, ...changes } : e
          ),
        },
      }
    }

    case 'DELETE_EVENT': {
      const { dateKey, eventId } = action
      const filtered = (state.events[dateKey] || []).filter(e => e.id !== eventId)
      const newEvents = { ...state.events }
      if (filtered.length === 0) delete newEvents[dateKey]
      else newEvents[dateKey] = filtered
      return { ...state, ...pushUndo(state), events: newEvents }
    }

    case 'ADD_RANGE': {
      const { dateKeys, event } = action
      const newEvents = { ...state.events }
      dateKeys.forEach(dk => {
        newEvents[dk] = [...(newEvents[dk] || []), { ...event, id: 'ev-' + nanoid() }]
      })
      return { ...state, ...pushUndo(state), events: newEvents }
    }

    case 'IMPORT_EVENTS': {
      // action.items = [{ dateKey, event }]
      const newEvents = { ...state.events }
      action.items.forEach(({ dateKey, event }) => {
        newEvents[dateKey] = [...(newEvents[dateKey] || []), { ...event, id: event.id || 'ev-' + nanoid() }]
      })
      return { ...state, ...pushUndo(state), events: newEvents }
    }

    case 'RESET_MONTH': {
      const { year, month } = action
      const newEvents = { ...state.events }
      // Remove all events for this month
      Object.keys(newEvents).forEach(dk => {
        const d = new Date(dk + 'T00:00:00')
        if (d.getFullYear() === year && d.getMonth() === month) {
          delete newEvents[dk]
        }
      })
      return { ...state, ...pushUndo(state), events: newEvents }
    }

    case 'ADD_CATEGORY': {
      const cat = { ...action.category, id: action.category.id || 'cat-' + nanoid(), deletable: true }
      return { ...state, categories: [...state.categories, cat] }
    }

    case 'EDIT_CATEGORY': {
      return {
        ...state,
        categories: state.categories.map(c =>
          c.id === action.categoryId ? { ...c, ...action.changes } : c
        ),
      }
    }

    case 'DELETE_CATEGORY': {
      const cat = state.categories.find(c => c.id === action.categoryId)
      if (!cat || !cat.deletable) return state
      return {
        ...state,
        categories: state.categories.filter(c => c.id !== action.categoryId),
      }
    }

    case 'UPDATE_SETTINGS': {
      return { ...state, settings: { ...state.settings, ...action.settings } }
    }

    case 'ACKNOWLEDGE_CONFLICT': {
      const existing = state.settings.acknowledgedConflicts || []
      if (existing.includes(action.dateKey)) return state
      return {
        ...state,
        settings: { ...state.settings, acknowledgedConflicts: [...existing, action.dateKey] },
      }
    }

    case 'SET_MONTH_NOTE': {
      return {
        ...state,
        settings: {
          ...state.settings,
          monthNotes: { ...state.settings.monthNotes, [action.monthKey]: action.note },
        },
      }
    }

    case 'UPDATE_SCHOOL_INFO': {
      return { ...state, schoolInfo: { ...state.schoolInfo, ...action.info } }
    }

    case 'TOGGLE_HEBREW_EVENT': {
      const { eventId, enabled } = action
      return {
        ...state,
        hebrewEventToggles: { ...state.hebrewEventToggles, [eventId]: enabled },
      }
    }

    case 'REORDER_CATEGORIES': {
      const { fromIndex, toIndex } = action
      const cats = [...state.categories]
      const [moved] = cats.splice(fromIndex, 1)
      cats.splice(toIndex, 0, moved)
      return { ...state, categories: cats }
    }

    case 'LOAD_STATE': {
      return { ...state, ...action.state, undoPast: [], undoFuture: [] }
    }

    case 'RESET_ALL': {
      return { ...buildInitialState() }
    }

    default:
      return state
  }
}

// ── Context ───────────────────────────────────────────────────────────────
const CalendarContext = createContext(null)

export function CalendarProvider({ children, readOnly = false }) {
  const sharedState = getSharedState()
  const { session, loading: authLoading } = useAuth()
  const userId = session?.user?.id ?? null
  const [collabUnlocked, setCollabUnlocked] = useState(false)
  const [cloudToast, setCloudToast] = useState(null) // null | 'synced' | 'newer' | 'error'
  /** Set while the cloud holds a DIFFERENT copy and the user hasn't chosen
   *  yet: { cloudState, savedAt, cloudUpdatedAt, dates, other }. Cloud saves are
   *  paused until they choose, so neither copy can overwrite the other. */
  const [cloudConflict, setCloudConflict] = useState(null)
  const debouncedSaveRef = useRef(null)
  /** Slug whose cloud row we have successfully READ. Cloud writes are refused
   *  for any other slug — never overwrite a calendar we haven't loaded. */
  const cloudReadyForSlug = useRef(null)

  const [state, dispatch] = useReducer(
    reducer,
    null,
    () => {
      if (sharedState) return hydrateState(sharedState)
      const stored = loadFromStorage()
      if (stored) return hydrateState(stored)
      return buildInitialState()
    }
  )

  // Latest state for the async cloud load, which can finish after an edit
  const stateRef = useRef(state)
  useEffect(() => { stateRef.current = state }, [state])

  /** updated_at of the cloud row this copy is based on. If the cloud still has
   *  that version, our differences are simply newer edits; if not, someone
   *  changed it elsewhere (or this copy never came from the cloud) and we ask. */
  const cloudVersion = useRef(null)
  const uploadRef = useRef(async (s, uid, slug) => {
    const key = `yayoe-calendar-v1-${slug}`
    const savedAt = await saveToCloud(uid, slug, s)
    if (!savedAt) return false
    cloudVersion.current = savedAt
    try {
      const raw = JSON.parse(localStorage.getItem(key))
      if (raw) localStorage.setItem(key, JSON.stringify({ ...raw, _cloudVersion: savedAt }))
    } catch { /* storage full — we'll ask next time instead of guessing */ }
    return true
  })
  /** What this page started with, to tell a real edit from an untouched calendar */
  const [initialState] = useState(state)

  // ── Cloud sync: load when userId becomes available ────────────────────────
  useEffect(() => {
    logger.info('sync', 'sync effect fired', {
      userId,
      hasSharedState: !!sharedState,
      hash: typeof window !== 'undefined' ? window.location.hash : '(n/a)',
      schoolCode: getSchoolCode(),
      storageKey: getStorageKey(),
      localBytes: (() => {
        try { return (localStorage.getItem(getStorageKey()) || '').length } catch { return -1 }
      })(),
    })
    if (sharedState || !userId) {
      logger.warn('sync', 'sync SKIPPED — no userId or shared view', {
        userId, hasSharedState: !!sharedState,
      })
      return
    }

    const slug = getSchoolCode() || 'default'
    const storageKey = getStorageKey() // pinned: the hash may change while we wait
    // Block cloud writes for this slug until the read below settles — see the
    // guard in the save effect.
    cloudReadyForSlug.current = null
    loadFromCloud(userId, slug).then(async cloud => {
      try {
      // Seed local index from all cloud calendars on every login
      try {
        const allEntries = await loadAllCalendarsFromCloud(userId)
        if (allEntries) seedIndexFromCloud(allEntries)
      } catch {}

      const localRaw = localStorage.getItem(storageKey)
      if (!cloud) {
        // Only upload something actually saved here — never the untouched starter calendar
        const hasLocalEvents = !!localRaw && Object.keys(stateRef.current.events || {}).length > 0
        if (hasLocalEvents) {
          logger.info('sync', 'no cloud data — uploading local state with events')
          uploadRef.current(stateRef.current, userId, slug).then(saved => {
            if (!saved) return
            setCloudToast('synced')
            setTimeout(() => setCloudToast(null), 3500)
          })
        } else {
          logger.info('sync', 'no cloud data and no local events — skipping upload')
        }
        return
      }

      const local = localRaw ? JSON.parse(localRaw) : null
      const cloudState = hydrateState(cloud.data)

      if (!local?._savedAt) {
        // Fresh computer with no local data — auto-apply cloud silently
        logger.info('sync', 'no local data — auto-applying cloud state')
        cloudVersion.current = cloud.updatedAt
        dispatch({ type: 'LOAD_STATE', state: cloudState })
        setCloudToast('synced')
        setTimeout(() => setCloudToast(null), 3500)
        return
      }

      const diff = compareCalendars(stateRef.current, cloudState)
      const plan = planSync({ same: diff.same, localCloudVersion: local._cloudVersion, cloudUpdatedAt: cloud.updatedAt })
      logger.info('sync', 'compared with cloud', { plan, dates: diff.dates.length, other: diff.other })
      if (plan === 'ask') {
        setCloudConflict({
          cloudState, savedAt: local._savedAt, cloudUpdatedAt: cloud.updatedAt,
          dates: diff.dates, other: diff.other,
        })
        setCloudToast('newer')
        return
      }
      cloudVersion.current = cloud.updatedAt
      if (plan === 'upload') uploadRef.current(stateRef.current, userId, slug)
      } finally {
        // The READ succeeded (whatever it found), so writing this slug is now
        // safe. In `finally` because the branches above return early.
        cloudReadyForSlug.current = slug
      }
    })
      // Deliberately do NOT unblock here: if we couldn't read the cloud, we
      // must never overwrite it with whatever local state we happen to hold.
      .catch(err => {
        logger.error('sync', 'cloud load failed', { error: err?.message })
        setCloudToast('error')
      })
  }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Cloud sync: save on every state change (debounced 2s) ─────────────────
  //
  // GUARD: never write to a slug we haven't READ yet. Without this, opening the
  // app on an origin with no localStorage (a new domain, another computer, a
  // fresh profile) starts from the seeded default state and can push that over
  // a real cloud calendar before the load finishes. That destroyed the live
  // 2026-27 calendar once — 90 dates + logo replaced by 83 seeded dates.
  // `cloudReadyForSlug` is set only after the load effect settles for that slug.
  useEffect(() => {
    if (sharedState || !userId) return
    const slug = getSchoolCode() || 'default'
    if (cloudReadyForSlug.current !== slug) return
    if (cloudConflict) return // user hasn't chosen which copy to keep
    if (!debouncedSaveRef.current) {
      debouncedSaveRef.current = debounce((...args) => uploadRef.current(...args), 2000)
    }
    debouncedSaveRef.current(state, userId, slug)
  }, [state, userId, sharedState, cloudConflict]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── One-time migration: register existing calendar in index on first load ──
  useEffect(() => {
    if (sharedState) return
    adoptExistingCalendarIfNeeded(getSchoolCode() || 'default', state)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Apply theme CSS variables whenever theme changes ───────────────────────
  useEffect(() => {
    const theme = getTheme(
      state.settings.theme,
      state.settings.customPrimary,
      state.settings.customAccent
    )
    applyThemeToCss(theme)
  }, [state.settings.theme, state.settings.customPrimary, state.settings.customAccent])

  // Auto-save to localStorage on every state change (stamp with time for cloud comparison)
  //
  // GUARD: do not persist before we know what we're looking at. This effect
  // runs on MOUNT with the seeded initial state and stamps `_savedAt = now`.
  // The cloud reconciliation below then compares that fresh timestamp against
  // the real cloud row and concludes "local is newer", so seeded data
  // permanently shadows the user's actual calendar — and clearing localStorage
  // never helps, because this rewrites it milliseconds after the next load.
  //
  // So: while auth is resolving, write nothing. Once resolved, a signed-in user
  // must wait for the cloud read to settle (cloudReadyForSlug); a signed-out
  // user is local-only and may save immediately.
  useEffect(() => {
    if (sharedState) return
    if (authLoading) return
    if (userId && cloudReadyForSlug.current !== (getSchoolCode() || 'default')) return
    // Never store an untouched starter calendar: before sign-in it would otherwise
    // pass for real data and later compete with the real calendar in the cloud.
    if (state === initialState && !localStorage.getItem(getStorageKey())) return
    // While a cloud conflict is unresolved cloudVersion keeps its old value, so
    // edits are kept here and the question is asked again next time.
    const { _cloudVersion } = loadFromStorage() || {}
    saveToStorage({ ...state, _savedAt: new Date().toISOString(), _cloudVersion: cloudVersion.current ?? _cloudVersion })
  }, [state, sharedState, userId, authLoading, cloudConflict, initialState])

  // Keyboard undo/redo
  useEffect(() => {
    const handler = (e) => {
      if (readOnly) return
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) return
      const isMac = navigator.platform.toUpperCase().includes('MAC')
      const mod = isMac ? e.metaKey : e.ctrlKey
      if (mod && e.key === 'z' && !e.shiftKey) { e.preventDefault(); dispatch({ type: 'UNDO' }) }
      if (mod && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) { e.preventDefault(); dispatch({ type: 'REDO' }) }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [readOnly])

  const academicMonths = useMemo(
    () => getAcademicMonths(state.settings.academicYear),
    [state.settings.academicYear]
  )

  // ── School day number map ─────────────────────────────────────────────────
  // Maps dateKey → school day number (1-based). Only populated when toggle is on.
  const schoolDayMap = useMemo(() => {
    const { showSchoolDayNumbers, firstDayOfSchool, lastDayOfSchool } = state.settings
    if (!showSchoolDayNumbers) return {}
    return countSchoolDays(firstDayOfSchool, lastDayOfSchool, state.events)?.numbers ?? {}
  }, [state.settings, state.events])

  function acceptCloudVersion() {
    if (!cloudConflict) return
    cloudVersion.current = cloudConflict.cloudUpdatedAt
    dispatch({ type: 'LOAD_STATE', state: cloudConflict.cloudState })
    setCloudConflict(null)
    setCloudToast(null)
  }

  // Clearing the conflict lets the cloud save effect run, which makes the cloud
  // match this device. That only ever happens because the user chose it.
  function keepLocalVersion() {
    if (cloudConflict) cloudVersion.current = cloudConflict.cloudUpdatedAt
    setCloudConflict(null)
    setCloudToast(null)
  }

  const value = {
    state,
    dispatch,
    readOnly: readOnly || (!!sharedState && !collabUnlocked) || state.settings.locked,
    isSharedView: !!sharedState,
    canUndo: state.undoPast.length > 0,
    canRedo: state.undoFuture.length > 0,
    collabUnlocked,
    setCollabUnlocked,
    academicMonths,
    schoolDayMap,
    cloudToast,
    cloudConflict,
    acceptCloudVersion,
    keepLocalVersion,
  }

  return <CalendarContext.Provider value={value}>{children}</CalendarContext.Provider>
}

export function useCalendar() {
  const ctx = useContext(CalendarContext)
  if (!ctx) throw new Error('useCalendar must be used within CalendarProvider')
  return ctx
}
