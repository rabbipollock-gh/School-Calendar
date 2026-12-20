# CLAUDE.md — School Calendar Builder

## Project Overview

A React + Vite single-page application for building and exporting Jewish school academic calendars. Built for Yeshiva Aharon Yaakov Ohr Eliyahu (YAYOE) but designed to be multi-school via school codes.

## Tech Stack

- **React 19** with hooks and context
- **Vite 8** (build tool)
- **Tailwind CSS 4** (utility classes)
- **jsPDF 4** — PDF generation
- **pdf.js (CDN, v3.11.174)** — PDF canvas preview (cross-browser, including Safari)
- **pptxgenjs** — PowerPoint export
- **lz-string** — URL compression for share links
- **ics** — iCalendar export

## Key Architecture

### State Management
All calendar state lives in `src/context/CalendarContext.jsx` via `useReducer`. Persisted to `localStorage` keyed by school code (`yayoe-calendar-v1-{schoolCode}`). Access state via `useCalendar()` hook.

Context exposes:
- `state` — events, categories, schoolInfo, settings
- `dispatch` — reducer actions
- `readOnly` — true when shared view (not unlocked) or locked
- `academicMonths` — memoized array of `{year, month}` objects for the academic year (Aug–Jun), recomputed when `settings.academicYear` changes
- `canUndo`, `canRedo`, `collabUnlocked`, `setCollabUnlocked`

### Academic Year
- Stored as `settings.academicYear` (e.g. `"2026-2027"`)
- `src/utils/academicMonths.js` — shared utility `getAcademicMonths(academicYear)` returns 11 months (Aug–Jun)
- All components must get months from `useCalendar().academicMonths` — **never import from useKeyboardNav.js**
- Hebrew year stored in `settings.hebrewYear` (e.g. `"5787"`)

### Events
- Stored as `{ [dateKey: string]: Event[] }` where dateKey is `"YYYY-MM-DD"`
- Each event: `{ id, category, label, time?, color?, banner? }`
- Categories: `{ id, name, color, icon, visible, deletable }`

### PDF Export (`src/utils/exportPDF.js` + `src/utils/pdf/`)
14 templates in three groups (whole year, to send home, for the wall) share one layout system,
and each works in four color styles (`LOOKS` in `pdf/palettes.js`).
Each template measures the real calendar and picks the largest type that fits; a calendar
that is too full gets extra pages. Letter and 11×17 are supported; the fridge card also has a half page, the wall poster is 24×36.
To add a template, add an entry to `TEMPLATES` in `pdf/templates.js`; the picker and tests pick it up.

### Themes
Defined in `src/utils/themeUtils.js` → `THEME_MAP`. Each theme has `primary`, `accent`, `shabbatBg`, `headerSubText`, etc. Applied as CSS custom properties (`--color-primary`, `--color-accent`, etc.).

### School Code Gate
`src/utils/schoolCode.js` — reads `?code=` URL param. `src/components/SchoolCodeGate.jsx` — blocks access without a valid code. YAYOE gets pre-loaded events; all other schools start blank.

### Share / Collab
`src/utils/shareUrl.js` — compresses full state into URL. `src/components/CollabModal.jsx` — password-based collaboration with "adopt & save" feature.

## File Map

```
src/
  App.jsx                    — root, modal state, keyboard nav wiring
  context/
    CalendarContext.jsx      — all state, reducer, academicMonths memoization
  components/
    Header.jsx               — top bar, export menu, share, lock, undo/redo
    Icon.jsx, Menu.jsx       — the one icon set; dropdown menu used by the top bar
    CalendarGrid.jsx         — shows the month view or the year view; arrow keys
    MonthView.jsx            — one large month with event names inside the days
    MonthBlock.jsx           — one small month in the year view
    DayCell.jsx              — a day in the year view, with its details card
    MonthEventList.jsx       — a month's events in words (used by all views)
    MonthNote.jsx            — the school's free-text note for a month
    Sidebar.jsx              — actions, event types, school days, hours
    MonthEventsPanel.jsx     — all events under the year view (eventsPanel === 'bottom')
    EventModal.jsx           — add/edit/delete events, inline range add
    BulkRangeModal.jsx       — add event across a date range
    SettingsDrawer.jsx       — all settings (school info, year, theme, backup)
    PDFPreviewModal.jsx      — PDF style picker + canvas preview (pdf.js)
    TemplateSelector.jsx     — calendar view template (classic/minimal/compact)
    CategoryManager.jsx      — manage event categories
    SearchModal.jsx          — search events (Cmd+K)
    HolidaySuggestionsPanel  — Jewish holiday suggestions
    ConflictPanel.jsx        — event conflict warnings
    YearPlanModal.jsx        — accept / change / skip screen for suggested dates
    CollabModal.jsx          — collaboration / share link
    SchoolCodeGate.jsx       — school code authentication
  utils/
    academicMonths.js        — getAcademicMonths(academicYear) shared utility
    hebrewDate.js            — Hebrew ⇄ civil date conversion (no yearly tables)
    schoolDays.js            — student / staff-only / no-school day counts
    syncCompare.js           — compares device and cloud copies; decides none / upload / ask
    nextYear.js, nextYearState.js — starts next year as a separate calendar
    planNextYear.js          — suggests a new year's events from last year's, with reasons
    exportPDF.js             — browser side of PDF export (fonts, logo, preview, download)
    pdf/sheet.js             — measured drawing: fits text, records every line, report() proves the result
    pdf/model.js             — calendar state → months, merged events, school info
    pdf/parts.js             — header, month grid, event list, bars, footer
    pdf/flow.js              — shared pieces: page frame, flowing event lists, small months
    pdf/templates.js         — TEMPLATES catalogue, paper sizes, year and wall layouts
    pdf/handouts.js          — send-home layouts: fridge card, brochure, tiles, by type, year planner
    pdf/palettes.js, build.js — looks; builds one PDF + report
    exportPPTX.js            — PowerPoint export
    exportICS.js             — iCalendar export
    exportCSV.js             — CSV export
    importCSV.js             — CSV import
    themeUtils.js            — THEME_MAP, getTheme(), applyThemeToCss()
    dateUtils.js             — date helpers
    shareUrl.js              — URL compression/decompression
    schoolCode.js            — school code from URL
    searchIndex.js           — event search indexing
    monthEntries.js          — on-screen event lists and week bars for one month
    dayInfo.js               — Hebrew date, holiday and Rosh Chodesh for one day
    pdfFonts.js              — Montserrat font loader for jsPDF
  hooks/
    useKeyboardNav.js        — arrow key navigation (academicYear param)
  data/
    defaultCategories.js     — built-in categories (no-school, holiday, etc.)
    defaultEvents.js         — YAYOE pre-loaded events + empty default
    hebrewCalendar.js        — Rosh Chodesh, holiday badges, suggestions (calculated for any year)
    hebrewMonthNames.js      — getHebrewMonthLabel(year, month, shabbatLabel)
```

## Development

```bash
npm run dev      # start dev server (Vite, hot reload)
npm run build    # production build → dist/
npm run preview  # preview production build
npm test         # unit tests (Node's built-in runner, tests/)
```

## Important Patterns

- **Never hardcode years.** All month arrays must come from `getAcademicMonths(academicYear)` or `useCalendar().academicMonths`.
- **PDF preview uses canvas** (pdf.js CDN), not `<iframe>` or `<object>` — required for Safari compatibility.
- **PDF text is never placed by guesswork.** Use `sheet.fit` / `sheet.textIn` / `sheet.paragraph`, never `doc.text` directly, and never drop events that don't fit (add a page instead). `npm test` fails if any template overlaps, cuts off, shrinks below 6.5pt or omits an event.
- **exportPDF preview returns `{ dataUri, report }`**; the report drives the fit message in the export window.
- **Never hand-type Jewish dates.** Use `fromHebrewDate()` / `getHolidayMap(academicYear)`.
- **Cloud sync**: never decide by clock time. `_cloudVersion` records which cloud row a device copy is based on; if contents differ and it doesn't match, ask the user.
- **Switching calendars** must go through `openCalendar(id)` in schoolCode.js.
- **Screen icons** come from `Icon.jsx`; do not use emoji as buttons. The view (month/year) is remembered per device, not in the calendar.
- **readOnly** must be checked before any dispatch that modifies state.
- **School-specific storage**: localStorage key includes school code — changing school code creates a fresh calendar.
- **cropLogo()** in exportPDF.js crops any logo to the chosen shape before embedding in PDFs.

## Deployment

Pushed to GitHub: `https://github.com/rabbipollock-gh/School-Calendar.git` (branch: `main`). Auto-deploys on push.
