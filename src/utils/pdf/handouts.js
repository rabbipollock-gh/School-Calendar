// Templates made to send home: fridge card, brochure, tiles, dates by type, year planner.
import { PT, lineHeight, mix, readable, textOn } from './sheet.js'
import { drawDays, drawFooter, drawInfo, hasInfo, infoNeed, layoutFooter } from './parts.js'
import { INFO, chunk, drawFlow, fitFlow, frame, listPages, monthsThenList, sizes, smallMonth } from './flow.js'

const yearLine = (model) => [model.years, model.hebrewYear].filter(Boolean).join(' • ')
const dated = (model) => model.months.flatMap(m => m.starting).map(e => ({ ...e, when: e.long }))

/** Logo, school name and year, stacked and centred in a coloured panel. */
function drawTitlePanel(sheet, model, pal, x, y, w, h, { u, logo }) {
  sheet.rect(x, y, w, h, pal.header)
  const pad = Math.min(w * 0.1, 18 * u)
  const iw = w - pad * 2
  const side = logo ? Math.min(w * 0.5, h * 0.36, 70 * u) : 0
  const name = sheet.fit(model.title, iw, h * 0.34, { font: 'title', max: 34 * u, min: 12, maxLines: 4 })
  const label = sheet.fit('School Calendar', iw, 20 * u, { font: 'subtitle', max: 18 * u, min: 9, maxLines: 1 })
  const year = sheet.fit(yearLine(model), iw, 20 * u, { font: 'subtitle', max: 18 * u, min: 9, maxLines: 1 })
  const gap = 7 * u
  let cy = y + (h - side - name.h - label.h - year.h - gap * (logo ? 3 : 2)) / 2
  if (logo) { sheet.doc.addImage(logo, 'PNG', x + (w - side) / 2, cy, side, side, 'logo'); cy += side + gap }
  sheet.draw(name, x + pad, cy, { w: iw, align: 'center', color: pal.headerText })
  cy += name.h + gap
  sheet.rect(x + w / 2 - 14 * u, cy - gap / 2 - 0.5, 28 * u, 1 * u, pal.rule)
  sheet.draw(label, x + pad, cy, { w: iw, align: 'center', color: pal.headerText })
  sheet.draw(year, x + pad, cy + label.h + gap / 2, { w: iw, align: 'center', color: pal.headerSub })
}

/** Front cover of the wall calendar, with school hours beneath the title. */
export function drawCover(sheet, model, pal, { u, logo }) {
  const W = sheet.W - sheet.margin * 2
  const foot = layoutFooter(sheet, model, W, u, { moon: false })
  sheet.rect(0, 0, sheet.W, sheet.H, pal.page)
  const infoW = W * 0.46
  const size = hasInfo(model) ? sizes(13 * u, 8).find(s => infoNeed(sheet, model, infoW - 12, s, pal) <= sheet.H * 0.3) ?? 8 : 0
  const infoH = size ? infoNeed(sheet, model, infoW - 12, size, pal) + 9 : 0
  const h = sheet.H - sheet.margin - foot.h - 4 - (infoH ? infoH + 8 : 0)
  drawTitlePanel(sheet, model, pal, 0, 0, sheet.W, h, { u, logo })
  sheet.rect(0, h, sheet.W, 1.2 * u, pal.rule)
  if (infoH) {
    const x = (sheet.W - infoW) / 2
    sheet.rect(x, h + 5, infoW, infoH, pal.card, { stroke: pal.cardBorder, lw: 0.3 })
    drawInfo(sheet, model, x + 6, h + 9, infoW - 12, infoH - 8, pal, { max: size, min: size })
  }
  drawFooter(sheet, foot, pal)
}

// ── Fridge card: months on the front, dates on the back ───────────────────
export function fridgeCard(sheet, model, pal, { u, logo }) {
  const front = frame(sheet, model, pal, { u, logo, headerH: 20 * u })
  const gap = 2 * u
  const W = sheet.W - sheet.margin * 2
  const cards = [...model.months, ...(hasInfo(model) ? [INFO] : [])]
  const w = (W - gap * 2) / 3
  const h = (front.H - gap * 3) / 4
  front.start(true)
  cards.forEach((m, i) => {
    const [x, y] = [sheet.margin + (i % 3) * (w + gap), front.top + Math.floor(i / 3) * (h + gap)]
    if (!m.info) return smallMonth(sheet, m, i, x, y, w, h, pal, model, 10.5 * u, 14 * u)
    sheet.rect(x, y, w, h, pal.card, { stroke: pal.cardBorder, lw: 0.3 })
    drawInfo(sheet, model, x + 1.8, y + 1.6, w - 3.6, h - 2.4, pal, { max: 10 * u, min: 6.5 })
  })

  const back = frame(sheet, { ...model, title: 'Dates to Remember' }, pal, { u, logo, headerH: 17 * u, moon: false })
  const f = fitFlow(sheet, model, pal, W, back.H - 1, { columns: [2], gap: 6 * u, max: 15 * u, min: 7.5, weekdays: true })
    || fitFlow(sheet, model, pal, W, back.H - 1, { columns: [2], gap: 6 * u, max: 9 * u, min: 7.5 })
  if (!f) return listPages(sheet, model, pal, { u, logo, cols: sheet.W < 150 ? 1 : 2, size: 9 })
  back.start(false)
  drawFlow(sheet, f.placed, sheet.margin, back.top + 1, f.w, f.gap, f.s, pal)
  sheet.eventText = f.s
}

// ── Brochure: prints on both sides of one sheet and folds in three ────────
export function brochure(sheet, model, pal, { u, logo }) {
  const panel = sheet.W / 3
  const pad = 7
  const inner = panel - pad * 2
  const bottom = sheet.H - sheet.margin

  // Outside, left to right: fold-in flap, back, front cover
  sheet.rect(0, 0, sheet.W, sheet.H, pal.page)
  const gap = 2 * u
  const w = (inner - gap) / 2
  const h = (bottom - pad - gap * 5) / 6
  model.months.forEach((m, i) => smallMonth(sheet, m, i, pad + (i % 2) * (w + gap), pad + Math.floor(i / 2) * (h + gap), w, h, pal, model, 8.25 * u, 10 * u))

  const x = panel + pad
  const foot = layoutFooter(sheet, model, inner, u)
  let top = pad + 3
  if (logo) {
    const side = panel * 0.34
    sheet.doc.addImage(logo, 'PNG', panel + (panel - side) / 2, top, side, side, 'logo')
    top += side + 5
  }
  const name = sheet.fit(model.title, inner, 24 * u, { font: 'title', max: 15 * u, min: 9, maxLines: 3 })
  sheet.draw(name, x, top, { w: inner, align: 'center', color: pal.heading })
  top += name.h + 6
  const infoRoom = bottom - foot.h - 8 - top
  if (hasInfo(model)) {
    const size = sizes(13 * u, 7.5).find(s => infoNeed(sheet, model, inner - 8, s, pal) <= infoRoom - 8) ?? 7.5
    const ih = infoNeed(sheet, model, inner - 8, size, pal) + 8
    sheet.rect(x, top, inner, ih, pal.card, { stroke: pal.cardBorder, lw: 0.3 })
    drawInfo(sheet, model, x + 4, top + 4, inner - 8, ih - 7, pal, { max: size, min: size })
  }
  drawFooter(sheet, foot, pal, inner, x)
  drawTitlePanel(sheet, model, pal, panel * 2, 0, panel, sheet.H, { u: u * 0.8, logo })

  // Inside: every date, across the three panels so no line crosses a fold
  const f = fitFlow(sheet, model, pal, sheet.W - pad * 2, bottom - pad - 14 * u, { columns: [3], gap: pad * 2, max: 15 * u, min: 8, weekdays: true })
  if (!f) return listPages(sheet, model, pal, { u, logo, cols: 3, size: 9 })
  sheet.newPage()
  sheet.rect(0, 0, sheet.W, sheet.H, pal.page)
  const headH = 13 * u
  sheet.rect(0, 0, sheet.W, headH, pal.header)
  sheet.rect(0, headH, sheet.W, 1 * u, pal.rule)
  sheet.textIn('Dates to Remember', pad, 5, inner, headH - 5.5, { font: 'title', max: 16 * u, min: 9, maxLines: 1, color: pal.headerText })
  sheet.textIn(yearLine(model), panel * 2 + pad, 5, inner, headH - 5.5, { font: 'subtitle', max: 13 * u, min: 8, maxLines: 1, align: 'right', color: pal.headerSub })
  drawFlow(sheet, f.placed, pad, headH + 4, f.w, f.gap, f.s, pal)
  sheet.eventText = f.s
}

// ── Dates grouped by type of day ──────────────────────────────────────────
export function sortedByType(sheet, model, pal, { u, logo }) {
  const all = dated(model)
  const known = new Set(model.types.map(t => t.id))
  // "Staff In-Service (No School)" belongs with the other days off, whatever its own type is
  const typeOf = (e) => (known.has('no-school') && /\bno school\b/i.test(e.label) ? 'no-school' : known.has(e.category) ? e.category : null)
  const groups = [...model.types, { id: null, name: 'Other Dates', color: '#6b7280' }]
    .map(t => ({ name: t.name, title: t.name, color: t.color, entries: all.filter(e => typeOf(e) === t.id) }))
  const opts = { groups, weekdays: true }
  const { top, H, start } = frame(sheet, model, pal, { u, logo, headerH: 22 * u, moon: false })
  const f = fitFlow(sheet, model, pal, sheet.W - sheet.margin * 2, H - 2, { columns: [2], gap: 7, max: 16 * u, min: 9, ...opts })
  if (!f) return listPages(sheet, model, pal, { u, logo, cols: 2, size: 10.5, first: true, ...opts })
  start(true)
  drawFlow(sheet, f.placed, sheet.margin, top + 2, f.w, f.gap, f.s, pal)
  sheet.eventText = f.s
}

// ── A tile for every date ─────────────────────────────────────────────────
export function eventTiles(sheet, model, pal, { u, logo }) {
  const tiles = dated(model)
  const { top, H: room, start } = frame(sheet, model, pal, { u, logo, headerH: 24 * u, moon: false })
  const H = room - 2
  const W = sheet.W - sheet.margin * 2
  const gap = 2.2 * u
  if (!tiles.length) return start(true)

  const measure = (s, cols) => {
    const w = (W - gap * (cols - 1)) / cols
    const parts = tiles.map(e => ({
      e,
      date: sheet.paragraph(e.when, w - 3, s + 1, 'title'),
      day: sheet.paragraph(e.weekday, w - 3, Math.max(7, s - 1.5)),
      name: sheet.paragraph([{ text: e.label, font: 'bold', color: pal.text }, { text: e.detail, color: pal.detail }], w - 3, s),
    }))
    return {
      s, cols, w, parts, ok: parts.every(p => p.date.ok && p.day.ok && p.name.ok),
      band: Math.max(...parts.map(p => p.date.h + p.day.h)) + 1.6, body: Math.max(...parts.map(p => p.name.h)) + 3,
    }
  }
  let best = null
  for (const s of sizes(15 * u, 8.5)) {
    for (const cols of [4, 5, 3, 6]) {
      const m = measure(s, cols)
      const rows = Math.ceil(tiles.length / cols)
      if (m.ok && rows * (m.band + m.body) + gap * (rows - 1) <= H) { best = { ...m, rows }; break }
    }
    if (best) break
  }
  if (!best) {   // more than a page of tiles
    const m = sizes(11 * u, 8).map(s => measure(s, 4)).find(q => q.ok && q.band + q.body <= H) || measure(8, 3)
    best = { ...m, rows: Math.max(1, Math.floor((H + gap) / (m.band + m.body + gap))) }
  }
  const { cols, w, band, body, parts } = best
  const h = Math.min((H - gap * (best.rows - 1)) / best.rows, (band + body) * 1.5)
  chunk(parts, best.rows * cols).forEach((list, page) => {
    start(page === 0)
    list.forEach((p, i) => {
      const x = sheet.margin + (i % cols) * (w + gap)
      const y = top + Math.floor(i / cols) * (h + gap)
      const ink = textOn(p.e.color)
      sheet.rect(x, y, w, h, pal.card, { stroke: p.e.color, lw: 0.4 })
      sheet.rect(x, y, w, band, p.e.color)
      const dy = y + (band - p.date.h - p.day.h) / 2
      sheet.draw(p.date, x + 1.5, dy, { w: w - 3, align: 'center', color: ink })
      sheet.draw(p.day, x + 1.5, dy + p.date.h, { w: w - 3, align: 'center', color: ink })
      sheet.draw(p.name, x + 1.5, y + band + (h - band - p.name.h) / 2, { w: w - 3, align: 'center' })
      sheet.cover(p.e.ids)
    })
  })
  sheet.eventText = best.s
}

// ── Year planner: one long row per month, weekdays lined up ───────────────
const SQUARES = 37   // a 31-day month that starts on Shabbos ends in square 37

/** Events one after another along a line, each with its colour chip. */
function runOn(sheet, items, w, size) {
  const chip = size * PT * 0.75
  const gap = size * PT * 1.3
  const placed = []
  let x = 0
  let line = 0
  let ok = true
  for (const it of items) {
    const p = sheet.paragraph(it.runs, 9999, size)
    const lead = it.color ? chip + 1 : 0
    const iw = lead + p.w
    if (iw > w) ok = false
    if (x && x + iw > w) { x = 0; line++ }
    placed.push({ it, p, x, line, lead })
    x += iw + gap
  }
  return { placed, chip, ok, h: items.length ? (line + 1) * lineHeight(size) * 1.08 : 0 }
}

export function yearPlanner(sheet, model, pal, { u, logo }) {
  const { top, H, start } = frame(sheet, model, pal, { u, logo })
  const label = 24 * u
  const x0 = sheet.margin + label
  const w = sheet.W - sheet.margin - x0
  const cw = w / SQUARES
  const dow = 5 * u
  const items = model.months.map(m => m.entries.map(e => ({
    color: e.color, ids: e.ids,
    runs: [{ text: e.when, font: 'bold', color: pal.heading }, { text: e.label, color: pal.text }, { text: e.detail && `(${e.detail})`, color: pal.detail }],
  })))
  const hours = model.hours.rows.map(r => ({ runs: [{ text: r.label, font: 'bold', color: pal.text }, { text: [r.time, r.note && `(${r.note})`].filter(Boolean).join(' '), color: pal.text }] }))
  if (model.hours.footnote) hours.push({ runs: [{ text: model.hours.footnote, color: pal.text }] })
  if (model.otherInfo) hours.push({ runs: [{ text: model.otherInfo, color: pal.text }] })
  const minCell = 5 * u
  let plan
  for (const s of sizes(12 * u, 7.5)) {
    const rows = items.map(list => runOn(sheet, list, w - 2, s))
    const info = runOn(sheet, hours, w - 2, s)
    const used = dow + rows.reduce((a, r) => a + minCell + r.h + 1.4, 0) + (hours.length ? info.h + 2 : 0)
    if (used <= H && info.ok && rows.every(r => r.ok)) { plan = { s, rows, info, spare: H - used }; break }
  }
  if (!plan) return monthsThenList(sheet, model, pal, { u, logo })
  start(true)
  const cell = minCell + Math.min(plan.spare / model.months.length, 2.5 * u)
  const extra = (plan.spare - (cell - minCell) * model.months.length) / model.months.length
  const names = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sh']
  for (let c = 0; c < SQUARES; c++) {
    sheet.textIn(names[c % 7], x0 + c * cw, top, cw, dow, { font: 'bold', max: 8.5 * u, min: 6.5, maxLines: 1, align: 'center', color: pal.heading })
  }
  const drawItems = (r, y) => {
    const lh = lineHeight(plan.s) * 1.08
    for (const q of r.placed) {
      const ly = y + q.line * lh
      if (q.it.color) sheet.rect(x0 + 1 + q.x, ly + (lh - r.chip) / 2 - 0.1, r.chip, r.chip, q.it.color)
      sheet.draw(q.p, x0 + 1 + q.x + q.lead, ly)
      if (q.it.ids) sheet.cover(q.it.ids)
    }
  }
  let y = top + dow
  model.months.forEach((m, i) => {
    const r = plan.rows[i]
    const h = cell + r.h + 1.4 + extra
    const tone = pal.month(i)
    sheet.rect(sheet.margin, y, label, h - 0.6, tone.bg)
    const name = sheet.fit(m.name, label - 3, h * 0.5, { font: 'title', max: 11 * u, min: 7, maxLines: 1 })
    const heb = sheet.fit(m.hebrew, label - 3, h * 0.5, { max: 8 * u, min: 6.5, maxLines: 2 })
    const ny = y + (h - 0.6 - name.h - heb.h) / 2
    sheet.draw(name, sheet.margin + 1.5, ny, { color: tone.text })
    sheet.draw(heb, sheet.margin + 1.5, ny + name.h, { color: tone.sub })
    sheet.rect(x0, y, w, h - 0.6, i % 2 ? pal.card : mix(pal.card, pal.shabbat, 0.35))
    // One long week: the same drawing as every other month, 37 squares wide
    drawDays(sheet, m, x0, y, w, cell, pal, model, 10 * u, SQUARES)
    drawItems(r, y + cell + 0.5)
    y += h
  })
  if (hours.length) {
    sheet.textIn('School Hours', sheet.margin, y + 0.6, label - 1, lineHeight(plan.s) * 1.08, { font: 'title', max: 9 * u, min: 6.5, maxLines: 1, color: readable(pal.heading, pal.page, 4) })
    drawItems(plan.info, y + 0.6)
  }
  sheet.eventText = plan.s
}
