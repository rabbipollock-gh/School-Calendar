// Compares two copies of a calendar by CONTENT rather than by save time.
//
// The browser stamps its copy first and the cloud stamps its own ~2s later, so
// after every normal edit the cloud looks "newer" even though both are the same.

const CONTENT_KEYS = ['events', 'categories', 'schoolInfo', 'settings', 'hebrewEventToggles']

/** JSON with object keys sorted — the database does not preserve key order. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(v => canonical(v ?? null)).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).filter(k => value[k] !== undefined).sort()
      .map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`
  }
  return JSON.stringify(value ?? null)
}

/** Dates with no events are equivalent to dates that are absent. */
function dropEmptyDates(events) {
  return Object.fromEntries(Object.entries(events || {}).filter(([, evs]) => evs?.length > 0))
}

/**
 * @returns {{ same: boolean, dates: string[], other: boolean }}
 *   dates — date keys whose events differ; other — anything else differs
 */
export function compareCalendars(a, b) {
  const evA = dropEmptyDates(a?.events)
  const evB = dropEmptyDates(b?.events)
  const dates = [...new Set([...Object.keys(evA), ...Object.keys(evB)])]
    .filter(dk => canonical(evA[dk]) !== canonical(evB[dk]))
    .sort()
  const other = CONTENT_KEYS.some(k => {
    if (k === 'events') return false
    const empty = k === 'categories' ? [] : {}
    return canonical(a?.[k] ?? empty) !== canonical(b?.[k] ?? empty)
  })
  return { same: dates.length === 0 && !other, dates, other }
}

/**
 * Decide what to do when this device and the cloud both have a copy.
 * 'none'   — identical
 * 'upload' — the cloud still has the version this copy was made from, so the
 *            differences are edits made here that never finished uploading
 * 'ask'    — the cloud changed elsewhere, or we can't tell where this copy came from
 */
export function planSync({ same, localCloudVersion, cloudUpdatedAt }) {
  if (same) return 'none'
  const based = localCloudVersion && Date.parse(localCloudVersion) === Date.parse(cloudUpdatedAt)
  return based ? 'upload' : 'ask'
}
