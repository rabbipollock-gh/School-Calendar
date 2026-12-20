// Returns the school code from the URL hash (e.g. /#yayoe → 'yayoe')
// Only allows alphanumeric + hyphens, lowercase
export function getSchoolCode() {
  const hash = window.location.hash.slice(1).trim()
  if (!hash) return null
  const clean = hash.toLowerCase().replace(/[^a-z0-9-]/g, '')
  return clean || null
}

// Converts a school name to a URL-safe slug (e.g. "Hillel Academy" → "hillel-academy")
export function slugify(name) {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

const CHOSEN_KEY = 'yayoe-chosen-calendar'

/** Switch to another of the user's calendars. Remembering the choice is what
 *  stops sign-in from sending them back to their main calendar. */
export function openCalendar(id) {
  try { localStorage.setItem(CHOSEN_KEY, id) } catch { /* storage full */ }
  window.location.hash = id
  window.location.reload()
}

/** True when the calendar in the address bar was opened through openCalendar(). */
export function isChosenCalendar() {
  try { return !!getSchoolCode() && localStorage.getItem(CHOSEN_KEY) === getSchoolCode() } catch { return false }
}
