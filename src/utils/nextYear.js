// Starts next year's calendar as a SEPARATE calendar. The current one is never touched.
import { hebrewYearFor } from './hebrewDate.js'
import { getSchoolCode } from './schoolCode.js'
import { getCalendarIndex, getTrashIndex, getStorageKeyForId, upsertCalendarEntry } from './calendarManager.js'
import { loadFromCloud, saveToCloud } from '../lib/supabaseSync.js'
import { nextAcademicYear, nextYearId, buildNextYearState } from './nextYearState.js'

export { nextAcademicYear }

/**
 * @returns {Promise<{ id: string }>} id of the new calendar
 * @throws if next year's calendar already exists, or it could not be saved
 */
export async function createNextYearCalendar(state, userId) {
  const academicYear = nextAcademicYear(state.settings.academicYear)
  const id = nextYearId(getSchoolCode() || 'calendar', academicYear)
  const label = academicYear.replace('-', '–')

  if (getTrashIndex().some(e => e.id === id)) {
    throw new Error(`A ${label} calendar is in Recently Deleted. Open Calendars to restore it or delete it for good.`)
  }
  const exists = getCalendarIndex().some(e => e.id === id)
    || localStorage.getItem(getStorageKeyForId(id))
    // Throws if the cloud can't be read — never create over something we can't see
    || (userId && await loadFromCloud(userId, id))
  if (exists) throw new Error(`You already have a ${label} calendar. Open Calendars to switch to it.`)

  const next = buildNextYearState(state, academicYear, String(hebrewYearFor(academicYear)), getSchoolCode() || 'default')
  if (userId && !(await saveToCloud(userId, id, next))) {
    throw new Error('The new calendar could not be saved to the cloud. Nothing was changed — please try again.')
  }
  try {
    localStorage.setItem(getStorageKeyForId(id), JSON.stringify(next))
  } catch {
    // Browser storage is full. Signed in, the cloud copy loads on open.
    if (!userId) throw new Error('This browser is out of storage space, so the new calendar was not created.')
  }
  upsertCalendarEntry(id, { name: next.schoolInfo?.name || 'My Calendar', academicYear })
  return { id }
}

/** Last year's calendar, as the source for this year's suggestions. Null if there isn't one. */
export async function loadPlanSource(settings, userId) {
  const id = settings.plannedFrom
  if (!id) return null
  const cloud = userId ? await loadFromCloud(userId, id) : null
  const saved = cloud?.data ?? JSON.parse(localStorage.getItem(getStorageKeyForId(id)))
  return saved?.events && saved?.settings?.academicYear ? saved : null
}
