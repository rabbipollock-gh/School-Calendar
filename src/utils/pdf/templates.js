// The PDF templates. Each one chooses its sizes by measuring the real calendar.
import { PT, lineHeight } from './sheet.js'
import {
  DOW_FULL, barsNeed, drawBarMonth, drawDays, drawFooter, drawHeader, drawInfo, drawList, drawMonthHead, drawRow,
  hasInfo, infoNeed, layoutFooter, layoutList, measureList, monthHeadH,
} from './parts.js'

export const PAPERS = {
  letter:  { name: 'Letter (8.5 × 11)', mm: [215.9, 279.4] },
  tabloid: { name: 'Large (11 × 17)',   mm: [279.4, 431.8] },
  poster:  { name: 'Poster (24 × 36)',  mm: [609.6, 914.4] },
}

const sizes = (max, min) => { const out = []; for (let s = max; s >= min - 0.001; s -= 0.25) out.push(s); return out }
const chunk = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n))
const INFO = { info: true }
const indexOf = (model, m) => model.months.indexOf(m)

/** Header and footer for the current page; returns the free area between them. */
function frame(sheet, model, pal, { u, logo, headerH = 19 * u, moon }) {
  const foot = layoutFooter(sheet, model, sheet.W - sheet.margin * 2, u, { moon })
  const top = headerH + 2.5
  return {
    top, foot, H: sheet.H - sheet.margin - foot.h - 1.2 - top,
    start(first) { if (!first) sheet.newPage(); drawHeader(sheet, model, pal, { h: headerH, logo, u }); drawFooter(sheet, foot, pal) },
  }
}

/** Every way to deal `items` into `n` columns in order, at most `most` each. */
function splits(count, n, most) {
  if (n === 1) return count <= most ? [[count]] : []
  return Array.from({ length: Math.min(most, count) }, (_, i) => i + 1).flatMap(k => splits(count - k, n - 1, most).map(r => [k, ...r]))
}

// ── Months in four or five columns, each with its own events underneath ───────────
// Read down each column. Columns may hold different numbers of months, so a busy
// September does not squeeze the rest of the year.
function monthsWithLists(sheet, model, pal, { u, logo }) {
  const { top, H, start } = frame(sheet, model, pal, { u, logo })
  const gap = 2.6
  const cards = [...model.months, ...(hasInfo(model) ? [INFO] : [])]

  const measure = (s, cell, cols) => {
    const w = (sheet.W - sheet.margin * 2 - gap * (cols - 1)) / cols
    const title = Math.min(12.5 * u, s + 2)
    return cards.map(m => {
      if (m.info) return infoNeed(sheet, model, w - 5, Math.max(7.5, s - 0.5), pal) + 4.5
      const list = measureList(sheet, m.entries, w - 3, s, pal)
      return monthHeadH(title) + m.weeks * cell + (list ? list + 2.6 : 0)
    })
  }
  const solve = (s, cell, cols) => {
    const need = measure(s, cell, cols)
    let best = null
    for (const split of splits(cards.length, cols, 5)) {
      let i = 0
      const heights = split.map(k => need.slice(i, i += k).reduce((a, b) => a + b, 0) + gap * (k - 1))
      const tallest = Math.max(...heights)
      if (tallest <= H && (!best || tallest < best.tallest)) best = { split, tallest, need }
    }
    return best && { ...best, s, cell, cols }
  }
  let p
  for (const cell of [5 * u, 4.6 * u, 4.2]) {
    for (const s of sizes(12 * u, cell > 4.4 ? 8.5 : 7.5)) if ((p = solve(s, cell, 4) || solve(s, cell, 5))) break
    if (p) break
  }
  if (!p) return monthsThenList(sheet, model, pal, { u, logo })

  // Use leftover height for taller days, as long as everything still fits
  while (p.cell < 8 * u) { const q = solve(p.s, p.cell + 0.1, p.cols); if (!q) break; p = q }
  start(true)
  const w = (sheet.W - sheet.margin * 2 - gap * (p.cols - 1)) / p.cols
  let i = 0
  p.split.forEach((k, c) => {
    const x = sheet.margin + c * (w + gap)
    // A column with fewer events gets taller days, then some blank space to write in
    const column = cards.slice(i, i + k)
    const free = H - gap * (k - 1) - p.need.slice(i, i + k).reduce((a, b) => a + b, 0)
    const weeks = column.reduce((a, m) => a + (m.weeks || 0), 0)
    const grow = weeks ? Math.min(free / weeks, Math.max(0, 7.5 * u - p.cell)) : 0
    const spare = (free - grow * weeks) / k
    let y = top
    for (const end = i + k; i < end; i++) {
      const m = cards[i]
      const h = p.need[i] + spare + grow * (m.weeks || 0)
      sheet.rect(x, y, w, h, pal.card, { stroke: pal.cardBorder, lw: 0.3 })
      if (m.info) drawInfo(sheet, model, x + 2.5, y + 2.3, w - 5, h - 4, pal, { max: p.s + 1.5, min: 7.5 })
      else {
        const t = drawMonthHead(sheet, m, i, x, y, w, pal, Math.min(12.5 * u, p.s + 2))
        const ly = drawDays(sheet, m, x, t, w, p.cell + grow, pal, model, 13 * u) + 1.5
        drawList(sheet, m.entries, x + 1.5, ly, w - 3, p.s, pal)
      }
      y += h + gap
    }
  })
  sheet.eventText = p.s
}

/** Too many events for one page: a page of months, then the full list in readable type. */
function monthsThenList(sheet, model, pal, { u, logo }) {
  const landscape = sheet.W > sheet.H
  const { top, H, start } = frame(sheet, model, pal, { u, logo })
  const cols = landscape ? 4 : 3
  const gap = 3
  const cards = [...model.months, ...(hasInfo(model) ? [INFO] : [])]
  const w = (sheet.W - sheet.margin * 2 - gap * (cols - 1)) / cols
  const rows = Math.ceil(cards.length / cols)
  const h = (H - gap * (rows - 1)) / rows
  start(true)
  cards.forEach((m, i) => {
    const [x, y] = [sheet.margin + (i % cols) * (w + gap), top + Math.floor(i / cols) * (h + gap)]
    if (m.info) {
      sheet.rect(x, y, w, h, pal.card, { stroke: pal.cardBorder, lw: 0.3 })
      drawInfo(sheet, model, x + 2.5, y + 2.5, w - 5, h - 4, pal, { max: 12 * u })
    } else smallMonth(sheet, m, i, x, y, w, h, pal, model, 11 * u, 18 * u)
  })
  listPages(sheet, model, pal, { u, logo, cols: landscape ? 3 : 2, size: 10 })
}

// ── One running list of every event, flowing through columns ──────────────
function listBlocks(sheet, model, w, size, pal) {
  return model.months.filter(m => m.starting.length).map(m => {
    const l = layoutList(sheet, m.starting, w, size, pal)
    return { m, ...l, headSize: size + 1.5, headH: lineHeight(size + 1.5) + size * PT * 0.6 }
  })
}

/** Flow the blocks into columns of height H. Returns placements, or null if n columns are not enough. */
function flow(blocks, n, H, size, keep = true) {
  const out = []
  let col = 0
  let y = 0
  for (const b of blocks) {
    const opening = b.headH + b.rows.slice(0, 2).reduce((a, r) => a + r.h, 0)
    // Keep short months in one piece
    if (y && (y + opening > H || (keep && b.rows.length <= 4 && y + b.headH + b.h > H))) { col++; y = 0 }
    out.push({ b, col, y })
    y += b.headH
    for (const r of b.rows) {
      if (y + r.h > H + 0.01) { col++; out.push({ b, col, y: 0, more: true }); y = b.headH }
      out.push({ b, r, col, y })
      y += r.h
    }
    y += size * PT * 0.8
  }
  return col < n ? out : null
}

function drawFlow(sheet, placed, x, y, w, gap, size, pal) {
  for (const p of placed) {
    const cx = x + p.col * (w + gap)
    if (p.r) { drawRow(sheet, p.r, cx, y + p.y, size, pal); continue }
    const t = sheet.paragraph(p.more ? `${p.b.m.name} (cont.)` : `${p.b.m.name} ${p.b.m.year}`, w, p.b.headSize, 'title')
    sheet.draw(t, cx, y + p.y, { color: pal.heading })
    const ly = y + p.y + t.h + size * PT * 0.08
    sheet.line(cx, ly, cx + w, ly, pal.rule, 0.5)
  }
}

/** Largest text at which the whole year's list fits the area. */
function fitFlow(sheet, model, pal, W, H, { columns, gap = 5, max, min }) {
  for (const s of sizes(max, min)) {
    for (const n of columns) {
      const w = (W - gap * (n - 1)) / n
      const blocks = listBlocks(sheet, model, w, s, pal)
      if (!blocks.every(b => b.ok)) continue
      const placed = flow(blocks, n, H, s) || flow(blocks, n, H, s, false)
      if (placed) return { s, w, gap, placed, n }
    }
  }
  return null
}

/** The full list on as many extra pages as it needs. */
function listPages(sheet, model, pal, { u, logo, cols, size, first = false }) {
  const { top, H, start } = frame(sheet, model, pal, { u, logo, moon: false })
  const gap = 7
  const w = (sheet.W - sheet.margin * 2 - gap * (cols - 1)) / cols
  const placed = flow(listBlocks(sheet, model, w, size, pal), 999, H - 2, size)
  const pages = Math.max(0, ...placed.map(p => Math.floor(p.col / cols)))
  for (let n = 0; n <= pages; n++) {
    start(first && n === 0)
    drawFlow(sheet, placed.filter(p => Math.floor(p.col / cols) === n).map(p => ({ ...p, col: p.col % cols })), sheet.margin, top + 2, w, gap, size, pal)
  }
  sheet.eventText = size
}

function smallMonth(sheet, m, i, x, y, w, h, pal, model, title, maxNumber) {
  sheet.rect(x, y, w, h, pal.card, { stroke: pal.cardBorder, lw: 0.3 })
  const t = drawMonthHead(sheet, m, i, x, y, w, pal, title)
  drawDays(sheet, m, x, t, w, (h - (t - y)) / m.weeks, pal, model, maxNumber)
}

// ── Months on top, every event together below ─────────────────────────────
function monthsOverPanel(sheet, model, pal, { u, logo }) {
  const { top, H, start } = frame(sheet, model, pal, { u, logo })
  const gap = 2.4
  // Six across keeps the months short, leaving room for larger event text
  const cols = 6
  const W = sheet.W - sheet.margin * 2
  const w = (W - gap * (cols - 1)) / cols
  const title = 8.5 * u
  const cards = [...model.months, ...(hasInfo(model) ? [INFO] : [])]
  let best = null
  for (const cell of [5.4, 5, 4.6, 4.3].map(c => c * u)) {
    const monthH = monthHeadH(title) + 6 * cell
    const panelH = H - 2 * (monthH + gap)
    const f = fitFlow(sheet, model, pal, W - 6, panelH - 4, { columns: [4, 3, 5], max: 12 * u, min: 8 })
    if (f && (!best || f.s > best.f.s + 0.6)) best = { f, monthH, panelH }
  }
  if (!best) return monthsThenList(sheet, model, pal, { u, logo })
  start(true)
  cards.forEach((m, i) => {
    const [x, y] = [sheet.margin + (i % cols) * (w + gap), top + Math.floor(i / cols) * (best.monthH + gap)]
    if (m.info) {
      sheet.rect(x, y, w, best.monthH, pal.card, { stroke: pal.cardBorder, lw: 0.3 })
      drawInfo(sheet, model, x + 1.8, y + 1.6, w - 3.6, best.monthH - 2.6, pal, { max: 9 * u, min: 6.5 })
    } else smallMonth(sheet, m, i, x, y, w, best.monthH, pal, model, title, 11 * u)
  })
  const py = top + 2 * (best.monthH + gap)
  sheet.rect(sheet.margin, py, W, best.panelH, pal.card, { stroke: pal.cardBorder, lw: 0.3 })
  drawFlow(sheet, best.f.placed, sheet.margin + 3, py + 2.2, best.f.w, best.f.gap, best.f.s, pal)
  sheet.eventText = best.f.s
}

// ── Months on the left, dates to know on the right ────────────────────────
function monthsBesideList(sheet, model, pal, { u, logo }) {
  const { top, H, start } = frame(sheet, model, pal, { u, logo })
  const gap = 2.4
  const leftW = (sheet.W - sheet.margin * 2) * 0.53
  const x = sheet.margin + leftW + 5
  const f = fitFlow(sheet, model, pal, sheet.W - sheet.margin - x, H, { columns: [2], gap: 4.5, max: 13 * u, min: 8 })
  if (!f) return monthsThenList(sheet, model, pal, { u, logo })
  const w = (leftW - gap * 2) / 3
  const h = (H - gap * 3) / 4
  start(true)
  ;[...model.months, ...(hasInfo(model) ? [INFO] : [])].forEach((m, i) => {
    const [mx, y] = [sheet.margin + (i % 3) * (w + gap), top + Math.floor(i / 3) * (h + gap)]
    if (m.info) {
      sheet.rect(mx, y, w, h, pal.card, { stroke: pal.cardBorder, lw: 0.3 })
      drawInfo(sheet, model, mx + 2, y + 1.8, w - 4, h - 3, pal, { max: 9.5 * u, min: 6.5 })
    } else smallMonth(sheet, m, i, mx, y, w, h, pal, model, 10 * u, 13 * u)
  })
  drawFlow(sheet, f.placed, x, top, f.w, f.gap, f.s, pal)
  sheet.eventText = f.s
}

// ── Calendar on the left of each card, its events on the right ────────────
function monthsWithSideLists(sheet, model, pal, { u, logo, cols, pages, maxText, minText, minCell, calendar }) {
  const { top, H, start } = frame(sheet, model, pal, { u, logo, headerH: 20 * u })
  const gap = 2.4
  const w = (sheet.W - sheet.margin * 2 - gap * (cols - 1)) / cols
  const calW = w * calendar
  const listW = w - calW - 4
  const cards = [...model.months, ...(hasInfo(model) ? [INFO] : [])]
  const columns = chunk(cards, 12 / pages / cols)   // filled top to bottom
  const plan = (s, cell) => {
    const title = Math.min(14 * u, s + 1.75)
    const need = columns.map(col => col.map(m => (m.info
      ? infoNeed(sheet, model, w - 6, s, pal) + 4.5
      : Math.max(monthHeadH(title) + m.weeks * cell, measureList(sheet, m.entries, listW, s, pal) + 3.2))))
    return { s, title, need, ok: need.every(n => n.reduce((a, b) => a + b, 0) + gap * (n.length - 1) <= H) }
  }
  let p
  for (const c of minCell) { p = sizes(maxText, minText).map(s => plan(s, c)).find(q => q.ok); if (p) break }
  if (!p) return monthsThenList(sheet, model, pal, { u, logo })
  columns.forEach((col, n) => {
    if (n % cols === 0) start(n === 0)
    const x = sheet.margin + (n % cols) * (w + gap)
    const spare = (H - gap * (col.length - 1) - p.need[n].reduce((a, b) => a + b, 0)) / col.length
    let y = top
    col.forEach((m, r) => {
      const h = p.need[n][r] + spare
      sheet.rect(x, y, w, h, pal.card, { stroke: pal.cardBorder, lw: 0.3 })
      if (m.info) drawInfo(sheet, model, x + 3, y + 2.3, w - 6, h - 3.8, pal, { max: p.s + 1.5, min: Math.min(7.5, p.s) })
      else {
        const t = drawMonthHead(sheet, m, indexOf(model, m), x, y, calW, pal, p.title)
        drawDays(sheet, m, x, t, calW, (y + h - t) / m.weeks, pal, model, 16 * u)
        sheet.line(x + calW, y, x + calW, y + h, pal.cardBorder, 0.3)
        drawList(sheet, m.entries, x + calW + 2, y + 1.8, listW, p.s, pal)
      }
      y += h + gap
    })
  })
  sheet.eventText = p.s
}

// ── Just the dates, in the largest type that fits one page ────────────────
function datesOnly(sheet, model, pal, { u, logo }) {
  const { top, H, start } = frame(sheet, model, pal, { u, logo, headerH: 22 * u, moon: false })
  const f = fitFlow(sheet, model, pal, sheet.W - sheet.margin * 2, H - 2, { columns: [2], gap: 8, max: 17 * u, min: 10 })
  // More than a page of dates: keep the type large and add pages
  if (!f) return listPages(sheet, model, pal, { u, logo, cols: 2, size: 11, first: true })
  start(true)
  drawFlow(sheet, f.placed, sheet.margin, top + 2, f.w, f.gap, f.s, pal)
  sheet.eventText = f.s
}

// ── One month per page ────────────────────────────────────────────────────
function oneMonthPerPage(sheet, model, pal, { u, logo, only, hebrew }) {
  const list = only == null ? model.months : [model.months[only]]
  const headerH = 21 * u
  const foot = layoutFooter(sheet, model, sheet.W - sheet.margin * 2, u, { extra: `${model.title} ${model.years}`, moon: false })
  const footH = foot.h + 2
  const top = headerH + 2
  const w = sheet.W - sheet.margin * 2
  const cw = w / 7
  const numberSize = (hebrew ? 17 : 18) * u
  const dowH = 8 * u
  const plans = list.map(m => {
    const cellH = (sheet.H - top - dowH - footH - sheet.margin) / m.weeks
    const room = cellH - numberSize * PT * 1.35 - 1.2
    // Most weeks share one size; a crowded week may go down to three quarters of it
    const size = sizes(14 * u, 7.5).find(s => barsNeed(sheet, m, cw, Math.max(7.5, s * 0.75)) <= room)
    return { m, cellH, size }
  })
  const size = Math.min(...plans.map(p => p.size ?? 7.5))
  plans.forEach(({ m, cellH }, i) => {
    if (i) sheet.newPage()
    drawHeader(sheet, { ...model, title: `${m.name} ${m.year}` }, pal, { h: headerH, logo, u, right: m.hebrew })
    const labels = [...DOW_FULL, model.shabbat]
    labels.forEach((d, c) => sheet.textIn(d, sheet.margin + c * cw, top, cw, dowH, { font: 'bold', max: 11 * u, min: 8, maxLines: 1, align: 'center', color: pal.heading }))
    const notes = (d) => {
      const taken = d.entries.some(e => d.holiday && e.label.toLowerCase().includes(d.holiday.toLowerCase()))
      const holiday = d.holiday && !taken && (hebrew || !d.entries.length) ? d.holiday : ''
      const rc = d.roshChodesh ? `Rosh Chodesh ${d.roshChodesh}` : ''
      const name = rc || holiday
      return hebrew ? [d.hebrewDate, name].filter(Boolean).map(t => t.replace(/ /g, '\u00A0')).join(' ') : name
    }
    drawBarMonth(sheet, m, sheet.margin, top + dowH, w, cellH, pal, model, { size, numberSize, notes })
    drawFooter(sheet, foot, pal)
  })
  sheet.eventText = size
}

// ── Wall poster: event names inside the days ──────────────────────────────
function wallPoster(sheet, model, pal, { u, logo }) {
  const { top, H, start } = frame(sheet, model, pal, { u, logo })
  const gap = 2 * u
  const cols = 3
  const w = (sheet.W - sheet.margin * 2 - gap * (cols - 1)) / cols
  const cw = w / 7
  const rows = chunk([...model.months, ...(hasInfo(model) ? [INFO] : [])], cols)
  const title = 11 * u
  const head = monthHeadH(title)
  const weeks = rows.map(r => Math.max(...r.filter(m => !m.info).map(m => m.weeks)))
  const cellH = (H - gap * (rows.length - 1) - head * rows.length) / weeks.reduce((a, b) => a + b, 0)
  const numberSize = 5 * u
  const room = cellH - numberSize * PT * 1.35 - 1.2
  // Most weeks share one size; a crowded week may go down to two thirds of it
  const size = sizes(7 * u, 10).find(s => model.months.every(m => barsNeed(sheet, m, cw, Math.max(6.5, s * 0.67)) <= room))
  if (!size) return monthsThenList(sheet, model, pal, { u, logo })
  start(true)
  let y = top
  rows.forEach((row, r) => {
    const h = head + weeks[r] * cellH
    row.forEach((m, c) => {
      const x = sheet.margin + c * (w + gap)
      if (m.info) {
        sheet.rect(x, y, w, h, pal.card, { stroke: pal.cardBorder, lw: 0.3 })
        return drawInfo(sheet, model, x + 4 * u, y + 4 * u, w - 8 * u, h - 6 * u, pal, { max: 13 * u })
      }
      const t = drawMonthHead(sheet, m, r * cols + c, x, y, w, pal, title)
      drawBarMonth(sheet, m, x, t, w, cellH, pal, model, { size, numberSize })
    })
    y += h + gap
  })
  sheet.eventText = size
}

// ── Catalogue shown in the export window ──────────────────────────────────
// best: what to use it for, in the reader's words. thumb: sketch drawn on the picker.
export const TEMPLATES = [
  { id: 'classic', name: 'Classic', best: 'The full year on one page, with each month’s events under it', thumb: 'lists', look: 'theme', landscape: true, draw: monthsWithLists },
  { id: 'traditional', name: 'Months + Event Panel', best: 'All the months on top, every event together below', thumb: 'panel', look: 'theme', landscape: true, draw: monthsOverPanel },
  { id: 'year-at-a-glance', name: 'Year at a Glance', best: 'Months on the left, dates to know on the right', thumb: 'beside', look: 'theme', landscape: true, draw: monthsBesideList },
  { id: 'portrait-classic', name: 'Classic Portrait', best: 'Upright page with events beside each month; good for binders', thumb: 'portrait', look: 'theme', draw: monthsWithSideLists, options: (u) => ({ cols: 2, pages: 1, maxText: 11 * u, minText: 7.5, minCell: [4.4 * u, 4.2], calendar: 0.5 }) },
  { id: 'large-print', name: 'Large Print', best: 'Three pages with big numbers and words, easy on the eyes', thumb: 'large', look: 'theme', isNew: true, draw: monthsWithSideLists, options: (u) => ({ cols: 1, pages: 3, maxText: 14 * u, minText: 10, minCell: [7 * u, 6], calendar: 0.48 }) },
  { id: 'dates-list', name: 'Dates to Remember', best: 'Just the dates in big type, one page for the fridge', thumb: 'list', look: 'theme', isNew: true, draw: datesOnly },
  { id: 'wall-poster', name: 'Wall Poster', best: 'Event names inside the days; made for a print shop (24 × 36)', thumb: 'poster', look: 'theme', isNew: true, papers: ['poster'], draw: wallPoster },
  { id: 'minimal', name: 'Clean & Light', best: 'White background and soft colors; uses the least ink', thumb: 'lists', look: 'light', landscape: true, draw: monthsWithLists },
  { id: 'bulletin-board', name: 'Bulletin Board', best: 'A different bright color for every month', thumb: 'lists', look: 'bright', landscape: true, draw: monthsWithLists },
  { id: 'dark-elegant', name: 'Dark Elegant', best: 'Dark background; best on screens, uses a lot of ink', thumb: 'lists', look: 'dark', landscape: true, draw: monthsWithLists },
  { id: 'portrait-monthly', name: 'Monthly Portrait', best: 'One month per page with room to write', thumb: 'month', look: 'theme', monthly: true, draw: oneMonthPerPage },
  { id: 'hebrew-monthly', name: 'Hebrew + English Monthly', best: 'One month per page, with the Hebrew date on every day', thumb: 'monthWide', look: 'theme', landscape: true, monthly: true, isNew: true, draw: oneMonthPerPage, options: () => ({ hebrew: true }) },
]

export const papersFor = (t) => t.papers || ['letter', 'tabloid']
