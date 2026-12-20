/** "2026-2027" → "2027-2028" */
export function nextAcademicYear(academicYear) {
  const start = (parseInt(academicYear, 10) || 2026) + 1
  return `${start}-${start + 1}`
}

/** ("yayoe", "2027-2028") → "yayoe-2027-28"; replaces a year already on the id. */
export function nextYearId(currentId, academicYear) {
  const [start, end] = academicYear.split('-')
  return `${currentId.replace(/-\d{4}(-\d{2,4})?$/, '')}-${start}-${end.slice(2)}`
}

/** School info, categories and look carry over; anything tied to a date does not. */
export function buildNextYearState(state, academicYear, hebrewYear, plannedFrom = '') {
  const { categories, schoolInfo, settings, hebrewEventToggles } = state
  return JSON.parse(JSON.stringify({
    events: {},
    categories,
    schoolInfo,
    hebrewEventToggles: hebrewEventToggles || {},
    settings: {
      ...settings,
      academicYear,
      hebrewYear,
      firstDayOfSchool: '',
      lastDayOfSchool: '',
      monthNotes: {},
      acknowledgedConflicts: [],
      plannedFrom, // id of the calendar that suggestions come from
      yearPlan: {},
      locked: false,
    },
  }))
}
