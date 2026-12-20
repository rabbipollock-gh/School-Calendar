import LZString from 'lz-string'

/**
 * Encode full calendar state into a compressed URL-safe base64 string
 */
export function encodeCalendarState(state) {
  try {
    const json = JSON.stringify(state)
    return LZString.compressToEncodedURIComponent(json)
  } catch (e) {
    console.error('encodeCalendarState failed:', e)
    return null
  }
}

/**
 * Decode compressed state from a URL param
 */
export function decodeCalendarState(encoded) {
  try {
    const json = LZString.decompressFromEncodedURIComponent(encoded)
    return JSON.parse(json)
  } catch (e) {
    console.error('decodeCalendarState failed:', e)
    return null
  }
}

/** Web hosts refuse addresses longer than about 8,000 characters. */
const MAX_LINK = 7500

/** Leaves out what makes a link too long: pictures and event ids. */
export function forLink({ events, categories, schoolInfo, settings }) {
  return {
    events: Object.fromEntries(Object.entries(events).filter(([, list]) => list?.length)
      // eslint-disable-next-line no-unused-vars
      .map(([day, list]) => [day, list.map(({ id, ...rest }) => rest)])),
    categories, settings,
    schoolInfo: { ...schoolInfo, logo: null, bannerImage: null },
  }
}

/** Gives events from a link their ids back. */
export function fromLink(state) {
  if (!state?.events) return state
  return {
    ...state,
    events: Object.fromEntries(Object.entries(state.events).map(([day, list]) =>
      [day, (list || []).map((ev, i) => ({ ...ev, id: ev.id || `ev-${day}-${i}` }))])),
  }
}

/**
 * Generate a full shareable URL with the calendar state embedded,
 * or null when the calendar is too full for a link that would open.
 */
export function generateShareUrl(state) {
  const encoded = encodeCalendarState(forLink(state))
  if (!encoded) return null
  const url = `${window.location.origin}${window.location.pathname}?cal=${encoded}`
  return url.length > MAX_LINK ? null : url
}

/**
 * Check if the current URL contains a shared calendar state
 * Returns the decoded state or null
 */
export function getSharedState() {
  const params = new URLSearchParams(window.location.search)
  const cal = params.get('cal')
  if (!cal) return null
  return fromLink(decodeCalendarState(cal))
}

/**
 * Copy text to clipboard with fallback
 */
export async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const el = document.createElement('textarea')
    el.value = text
    document.body.appendChild(el)
    el.select()
    document.execCommand('copy')
    document.body.removeChild(el)
    return true
  }
}
