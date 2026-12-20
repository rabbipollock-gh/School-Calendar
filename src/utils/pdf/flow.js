// Pieces that several templates share: page frame, flowing event lists, small months.
import { PT, lineHeight, textOn } from './sheet.js'
import { drawDays, drawFooter, drawHeader, drawInfo, drawMonthHead, drawRow, hasInfo, layoutFooter, layoutList } from './parts.js'

export const sizes = (max, min) => { const out = []; for (let s = max; s >= min - 0.001; s -= 0.25) out.push(s); return out }
export const chunk = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n))
export const INFO = { info: true }

/** Header and footer for the current page; returns the free area between them. */
export function frame(sheet, model, pal, { u, logo, headerH = 19 * u, moon }) {
  const foot = layoutFooter(sheet, model, sheet.W - sheet.margin * 2, u, { moon })
  const top = headerH + 2.5
  return {
    top, foot, H: sheet.H - sheet.margin - foot.h - 1.2 - top,
    start(first) { if (!first) sheet.newPage(); drawHeader(sheet, model, pal, { h: headerH, logo, u }); drawFooter(sheet, foot, pal) },
  }
}

/** Too many events for one page: a page of months, then the full list in readable type. */
export function monthsThenList(sheet, model, pal, { u, logo }) {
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
/** Groups of entries with a heading: by default one per month. `title` and `color` are optional. */
export const monthGroups = (model) => model.months.map((m, i) => ({ name: m.name, title: `${m.name} ${m.year}`, entries: m.starting, i }))

export function listBlocks(sheet, groups, w, size, pal, opts) {
  return groups.filter(g => g.entries.length).map(g => {
    const l = layoutList(sheet, g.entries, w, size, pal, opts)
    const headSize = size + 1.5
    return { g, ...l, headSize, headH: lineHeight(headSize) + size * PT * (g.color ? 1.1 : 0.6) }
  })
}

/** Flow the blocks into columns of height H. Returns placements, or null if n columns are not enough. */
export function flow(blocks, n, H, size, keep = true) {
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

export function drawFlow(sheet, placed, x, y, w, gap, size, pal) {
  for (const p of placed) {
    const cx = x + p.col * (w + gap)
    if (p.r) { drawRow(sheet, p.r, cx, y + p.y, size, pal); continue }
    const { g, headSize } = p.b
    const text = p.more ? `${g.name} (cont.)` : g.title
    if (g.color) {
      const h = lineHeight(headSize) + size * PT * 0.35
      sheet.rect(cx, y + p.y, w, h, g.color, { r: 0.8 })
      sheet.textIn(text, cx + 2, y + p.y, w - 4, h, { font: 'title', max: headSize, min: 7, maxLines: 1, color: textOn(g.color) })
      continue
    }
    const t = sheet.paragraph(text, w, headSize, 'title')
    const ink = pal.monthInk?.(g.i)
    sheet.draw(t, cx, y + p.y, { color: ink || pal.heading })
    const ly = y + p.y + t.h + size * PT * 0.08
    sheet.line(cx, ly, cx + w, ly, ink || pal.rule, 0.5)
  }
}

/** Largest text at which the whole year's list fits the area. */
export function fitFlow(sheet, model, pal, W, H, { columns, gap = 5, max, min, groups = monthGroups(model), ...opts }) {
  for (const s of sizes(max, min)) {
    for (const n of columns) {
      const w = (W - gap * (n - 1)) / n
      const blocks = listBlocks(sheet, groups, w, s, pal, opts)
      if (!blocks.every(b => b.ok)) continue
      const placed = flow(blocks, n, H, s) || flow(blocks, n, H, s, false)
      if (placed) return { s, w, gap, placed, n }
    }
  }
  return null
}

/** The full list on as many extra pages as it needs. */
export function listPages(sheet, model, pal, { u, logo, cols, size, first = false, groups = monthGroups(model), ...opts }) {
  const { top, H, start } = frame(sheet, model, pal, { u, logo, moon: false })
  const gap = 7
  const w = (sheet.W - sheet.margin * 2 - gap * (cols - 1)) / cols
  const placed = flow(listBlocks(sheet, groups, w, size, pal, opts), 999, H - 2, size)
  const pages = Math.max(0, ...placed.map(p => Math.floor(p.col / cols)))
  for (let n = 0; n <= pages; n++) {
    start(first && n === 0)
    drawFlow(sheet, placed.filter(p => Math.floor(p.col / cols) === n).map(p => ({ ...p, col: p.col % cols })), sheet.margin, top + 2, w, gap, size, pal)
  }
  sheet.eventText = size
}

export function smallMonth(sheet, m, i, x, y, w, h, pal, model, title, maxNumber) {
  sheet.rect(x, y, w, h, pal.card, { stroke: pal.cardBorder, lw: 0.3 })
  const t = drawMonthHead(sheet, m, i, x, y, w, pal, title)
  drawDays(sheet, m, x, t, w, (h - (t - y)) / m.weeks, pal, model, maxNumber)
}

