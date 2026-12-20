// Building blocks shared by every PDF template.
import { PT, lineHeight, mix, rgb, textOn } from './sheet.js'

// ── Page header ───────────────────────────────────────────────────────────
export function drawHeader(sheet, model, pal, { h, logo, right, u = 1 }) {
  sheet.rect(0, 0, sheet.W, sheet.H, pal.page)
  sheet.rect(0, 0, sheet.W, h - 1.2 * u, pal.header)
  sheet.rect(0, h - 1.2 * u, sheet.W, 1.2 * u, pal.rule)
  const top = 5
  const inner = h - 1.2 * u - top - 1.2
  let x = sheet.margin + 1
  if (logo) {
    sheet.doc.addImage(logo, 'PNG', x, top - 0.8, inner + 1.4, inner + 1.4, 'logo')
    x += inner + 4.5
  }
  const subtitle = right ?? [model.years, model.hebrewYear].filter(Boolean).join(' • ')
  const rightW = Math.min(sheet.width(subtitle, 'subtitle', 13 * u), sheet.W * 0.3)
  sheet.textIn(subtitle, sheet.W - sheet.margin - rightW, top, rightW, inner, { font: 'subtitle', max: 13 * u, min: 8, maxLines: 1, align: 'right', color: pal.headerSub })
  sheet.textIn(model.title, x, top, sheet.W - sheet.margin - rightW - 6 - x, inner, { font: 'title', max: 21 * u, min: 9, maxLines: 2, color: pal.headerText })
}

// ── Event lists: colour chip, date column, event ──────────────────────────
const CHIP = 1.4
const PAD = 1.3
const entryGap = (size) => size * PT * 0.3

/** Measure a list. Dates share one column, so names line up. Long dates wrap if that saves space. */
export function layoutList(sheet, entries, w, size, pal, { weekdays } = {}) {
  const list = weekdays ? entries.map(e => ({ ...e, after: e.weekday })) : entries
  return bestList(sheet, list, w, size, pal)
}

function bestList(sheet, entries, w, size, pal) {
  const oneLine = listWith(sheet, entries, w, size, pal, w * 0.4)
  const widest = Math.max(0, ...entries.flatMap(e => `${e.when} ${e.after || ''}`.split(/[ \u200B]/)).map(t => sheet.width(t.replace(/\u00A0/g, ' '), 'bold', size)))
  const wrapped = listWith(sheet, entries, w, size, pal, widest + 0.1)
  return oneLine.ok && oneLine.h <= wrapped.h ? oneLine : wrapped
}

function listWith(sheet, entries, w, size, pal, dateMax) {
  const dates = entries.map(e => sheet.paragraph([{ text: e.when, font: 'bold', color: pal.heading }, { text: e.after, color: pal.detail }], dateMax, size))
  const dateW = Math.max(0, ...dates.map(d => d.w))
  const nameW = w - CHIP - PAD - dateW - size * PT * 0.55
  let y = 0
  const rows = entries.map((e, i) => {
    const name = sheet.paragraph([{ text: e.label, color: pal.text }, { text: e.detail && `(${e.detail})`, color: pal.detail }], nameW, size)
    const row = { e, date: dates[i], name, y, h: Math.max(name.h, dates[i].h) + entryGap(size), x: CHIP + PAD + dateW + size * PT * 0.55 }
    y += row.h
    return row
  })
  return { rows, h: y, size, ok: rows.every(r => r.name.ok && r.date.ok) }
}

export const measureList = (sheet, entries, w, size, pal) => {
  const l = layoutList(sheet, entries, w, size, pal)
  return l.ok ? l.h : Infinity
}

export function drawRow(sheet, row, x, y, size, pal) {
  sheet.rect(x, y + 0.3, CHIP, row.h - entryGap(size) - 0.6, row.e.color)
  sheet.draw(row.date, x + CHIP + PAD, y, { color: pal.heading })
  sheet.draw(row.name, x + row.x, y, { color: pal.text })
  sheet.cover(row.e.ids)
}

export function drawList(sheet, entries, x, y, w, size, pal) {
  layoutList(sheet, entries, w, size, pal).rows.forEach(r => drawRow(sheet, r, x, y + r.y, size, pal))
}

// ── Month block (title, weekday names, coloured days) ─────────────────────
const DOW = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sh']
export const DOW_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']

export const monthHeadH = (titleSize) => titleSize * PT * 1.75 + Math.max(7, titleSize * 0.65) * PT * 1.55

export function drawMonthHead(sheet, m, i, x, y, w, pal, titleSize, { labels = DOW, dowSize = Math.max(7, titleSize * 0.65) } = {}) {
  const tone = pal.month(i)
  const th = titleSize * PT * 1.75
  sheet.rect(x, y, w, th, tone.bg)
  const pad = 1.8
  // Every month uses the same heading size, so November is not smaller than May.
  // The year is left out when it does not fit; the page header shows it.
  const fits = (size, text, hebrew) => sheet.months.every(k => sheet.width(text(k), 'title', size)
    + (hebrew ? 2 + sheet.width(k.hebrew, 'body', Math.max(6.5, size * 0.68)) : 0) <= w - pad * 2)
  const full = (k) => `${k.name} ${k.year}`
  const short = (k) => k.name
  let size = titleSize
  while (size > 7.25 && !fits(size, short, true)) size -= 0.25
  const hebrew = fits(size, short, true)
  const name = sheet.paragraph((hebrew && fits(size, full, true) ? full : short)(m), w - pad * 2, size, 'title')
  sheet.draw(name, x + pad, y + (th - name.h) / 2, { color: tone.text })
  const rest = w - name.w - pad * 2 - 1.5
  if (hebrew) sheet.textIn(m.hebrew, x + w - pad - rest, y, rest, th, { max: Math.max(6.5, size * 0.8), min: 6.5, maxLines: 1, align: 'right', color: tone.sub })
  const dh = dowSize * PT * 1.55
  if (pal.dowBg) sheet.rect(x, y + th, w, dh, pal.dowBg)
  const cw = w / 7
  labels.forEach((d, c) => sheet.textIn(d, x + c * cw + 0.4, y + th, cw - 0.8, dh, { font: 'bold', max: dowSize, min: 6.5, maxLines: 1, align: 'center', color: pal.dow }))
  return y + th + dh
}

const tint = (color) => mix(color, '#ffffff', 0.68)

/** Grid of day numbers with event colours filling the day. */
export function drawDays(sheet, m, x, y, w, cellH, pal, model, maxNumber = 16, across = 7) {
  const cw = w / across
  const weeks = Math.ceil((m.offset + m.days.length) / across)
  // One number size for the whole month: 28 is the widest
  let size = maxNumber
  while (size > 7 && (sheet.width('28', 'bold', size) > cw * 0.57 || size * PT * 1.25 > cellH)) size -= 0.25
  for (let r = 0; r <= weeks; r++) sheet.line(x, y + r * cellH, x + w, y + r * cellH, pal.grid, 0.15)
  for (const d of m.days) {
    const pos = m.offset + d.day - 1
    const cx = x + (pos % across) * cw
    const cy = y + Math.floor(pos / across) * cellH
    const colors = [...new Set(d.entries.map(e => e.color))]
    if (d.dow === 6 && model.shadeShabbat) sheet.rect(cx, cy, cw, cellH, pal.shabbat)
    const bg = (c) => (pal.dayStyle === 'tint' ? tint(c) : c)
    colors.forEach((c, k) => sheet.rect(cx + 0.3 + (k * (cw - 0.6)) / colors.length, cy + 0.3, (cw - 0.6) / colors.length, cellH - 0.6, bg(c)))
    const under = colors.length ? bg(colors[0]) : d.dow === 6 && model.shadeShabbat ? pal.shabbat : pal.card
    sheet.textIn(String(d.day), cx, cy, cw, cellH, { font: 'bold', max: size, min: size, maxLines: 1, align: 'center', color: colors.length ? textOn(under) : pal.day })
    if (d.roshChodesh) {
      const r = Math.min(size * PT * 0.24, cellH * 0.16, cw * 0.085)
      sheet.crescent(cx + cw - r * 1.25 - 0.3, cy + r * 1.3 + 0.3, r, colors.length ? textOn(under) : pal.moon, under)
    }
  }
  return y + weeks * cellH
}

// ── Multi-day bars inside day cells (monthly pages and wall poster) ───────
function weekBars(m) {
  return Array.from({ length: m.weeks }, (_, wk) => {
    const days = m.days.filter(d => Math.floor((m.offset + d.day - 1) / 7) === wk)
    const bars = new Map()
    for (const d of days) {
      for (const e of d.entries) {
        const id = e.key + e.dates[0]
        if (!bars.has(id)) bars.set(id, { e, c0: d.dow, c1: d.dow, ids: [] })
        const b = bars.get(id)
        b.c1 = d.dow
        b.ids.push(`${d.dk}|${e.key}`)
      }
    }
    const lanes = []
    for (const b of [...bars.values()].sort((p, q) => p.c0 - q.c0 || q.c1 - p.c1)) {
      const lane = lanes.find(l => l[l.length - 1].c1 < b.c0)
      if (lane) lane.push(b); else lanes.push([b])
    }
    return lanes
  })
}
const barRuns = (e, color) => [{ text: e.label, font: 'bold', color }, { text: e.detail, color }]

/** Height the fullest week needs for its bars at this text size (Infinity when a word is too wide). */
const lanesNeed = (sheet, lanes, cw, size) => lanes.reduce((sum, lane) => sum + 1.6 + Math.max(...lane.map(b => {
  const p = sheet.paragraph(barRuns(b.e), (b.c1 - b.c0 + 1) * cw - 2.2, size)
  return p.ok ? p.h : Infinity
})), 0)
export const barsNeed = (sheet, m, cw, size) => Math.max(0, ...weekBars(m).map(l => lanesNeed(sheet, l, cw, size)))

export function drawBarMonth(sheet, m, x, y, w, cellH, pal, model, { size, numberSize, notes, minis }) {
  const cw = w / 7
  const numH = numberSize * PT * 1.35
  for (const d of m.days) {
    const pos = m.offset + d.day - 1
    const cx = x + (pos % 7) * cw
    const cy = y + Math.floor(pos / 7) * cellH
    sheet.rect(cx, cy, cw, cellH, d.dow === 6 && model.shadeShabbat ? pal.shabbat : pal.card, { stroke: pal.cardBorder, lw: 0.2 })
    const n = sheet.textIn(String(d.day), cx + 1.2, cy + 0.5, cw - 2.4, numH, { font: 'bold', max: numberSize, min: numberSize, maxLines: 1, color: pal.day })
    const note = notes?.(d)
    if (note) {
      const nx = cx + 1.2 + n.w + 1.2
      sheet.textIn(note, nx, cy + 0.5, cx + cw - 1 - nx, numH + 0.8, { max: Math.min(9, numberSize * 0.7), min: 6.5, maxLines: 2, align: 'right', color: pal.heading })
    } else if (d.roshChodesh) {
      const r = numberSize * PT * 0.3
      sheet.crescent(cx + cw - r * 1.8, cy + numH * 0.55, r, pal.moon, d.dow === 6 && model.shadeShabbat ? pal.shabbat : pal.card)
    }
  }
  if (minis) drawMinis(sheet, m, x, y, cw, cellH, pal)
  weekBars(m).forEach((lanes, wk) => {
    let by = y + wk * cellH + numH + 0.8
    // A crowded week may use smaller type than the rest
    let s = size
    while (s > 6.5 && lanesNeed(sheet, lanes, cw, s) > cellH - numH - 1.2) s -= 0.25
    for (const lane of lanes) {
      const ps = lane.map(b => sheet.paragraph(barRuns(b.e, textOn(b.e.color)), (b.c1 - b.c0 + 1) * cw - 2.2, s))
      const h = Math.max(...ps.map(p => p.h)) + 1
      lane.forEach((b, i) => {
        const bx = x + b.c0 * cw + 0.5
        const bw = (b.c1 - b.c0 + 1) * cw - 1
        sheet.rect(bx, by, bw, h, b.e.color, { r: 0.8 })
        sheet.draw(ps[i], bx + 0.6, by + (h - ps[i].h) / 2, { w: bw - 1.2, align: b.c1 > b.c0 ? 'center' : 'left' })
        sheet.cover(b.ids)
      })
      by += h + 0.6
    }
    if (by > y + (wk + 1) * cellH + 0.7) sheet.problem(`${m.name} has more events in one week than fit`)
  })
}

/** Last month and next month, small, in two empty squares before or after the month. */
function drawMinis(sheet, m, x, y, cw, cellH, pal) {
  const tail = m.weeks * 7 - m.offset - m.days.length
  const at = m.offset >= 2 ? [0, 0] : tail >= 2 ? [m.weeks - 1, 5] : null
  if (!at) return
  const size = Math.min(10, cw * 0.24, (cellH - 1.5) / 7.45 / lineHeight(1))
  if (size < 6.5) return
  const lh = lineHeight(size) + 0.02
  ;[-1, 1].forEach((step, i) => {
    const first = new Date(m.year, m.month + step, 1)
    const count = new Date(m.year, m.month + step + 1, 0).getDate()
    const cx = x + (at[1] + i) * cw + 1.2
    const w = cw - 2.4
    const top = y + at[0] * cellH + (cellH - lh * 7.4) / 2
    sheet.textIn(first.toLocaleString('en-US', { month: 'long' }), cx, top, w, lh * 1.3, { font: 'bold', max: size + 0.5, min: 6.5, maxLines: 1, align: 'center', color: pal.heading })
    for (let d = 1; d <= count; d++) {
      const pos = first.getDay() + d - 1
      sheet.textIn(String(d), cx + (pos % 7) * (w / 7), top + lh * (1.4 + Math.floor(pos / 7)), w / 7, lh, { max: size, min: 6.5, maxLines: 1, align: 'center', color: pal.detail })
    }
  })
}

// ── School hours card ─────────────────────────────────────────────────────
export const hasInfo = (model) => model.hours.rows.length > 0 || !!model.otherInfo

function infoLayout(sheet, model, w, size, pal) {
  const items = []
  const gap = size * PT * 0.35
  const add = (runs, after, font, color) => items.push({ p: sheet.paragraph(runs, w, size, font), after, color })
  if (model.hours.rows.length) {
    add('School Hours', gap * 1.4, 'title', pal.heading)
    for (const r of model.hours.rows) add([{ text: r.label, font: 'bold' }, { text: r.time }, { text: r.note && `(${r.note})` }], gap)
    if (model.hours.footnote) add(model.hours.footnote, gap)
  }
  if (model.otherInfo) { add('Other Information', gap * 1.4, 'title', pal.heading); add(model.otherInfo, 0) }
  return { items, size, h: items.reduce((s, i) => s + i.p.h + i.after, 0), ok: items.every(i => i.p.ok) }
}

export const infoNeed = (sheet, model, w, size, pal) => { const l = infoLayout(sheet, model, w, size, pal); return l.ok ? l.h : Infinity }

export function drawInfo(sheet, model, x, y, w, h, pal, { max = 11, min = 7 } = {}) {
  let l
  for (let s = max; s >= min; s -= 0.25) { l = infoLayout(sheet, model, w, s, pal); if (l.ok && l.h <= h) break }
  if (!l.ok || l.h > h + 0.01) sheet.problem('The school information does not fit')
  let cy = y
  for (const it of l.items) {
    sheet.draw(it.p, x, cy, { color: it.color || pal.text })
    cy += it.p.h + it.after
  }
}

// ── Footer: colour key, then contact line ─────────────────────────────────
function keyLayout(sheet, items, w, size) {
  const chip = size * PT * 0.9
  const gap = size * PT * 1.5
  const lines = [[]]
  let cx = 0
  for (const it of items) {
    const iw = chip + 1.2 + sheet.width(it.name, 'body', size)
    if (cx && cx + iw > w) { lines.push([]); cx = 0 }
    lines[lines.length - 1].push({ ...it, cx, iw })
    cx += iw + gap
  }
  return { lines, chip, size, lh: lineHeight(size) * 1.12 }
}

export function layoutFooter(sheet, model, w, u, { extra, moon = true } = {}) {
  const items = model.legend.length ? [...model.legend, ...(moon ? [{ name: 'Rosh Chodesh', moon: true }] : [])] : []
  let key = null
  if (items.length) {
    // Prefer one line; a long key wraps rather than shrinking below 7.5pt
    for (let s = 9.5 * u; s >= 7.5 && (!key || key.lines.length > 1); s -= 0.25) key = keyLayout(sheet, items, w, s)
  }
  const contact = [extra, ...model.contact].filter(Boolean).join('  •  ')
  let line = contact ? sheet.fit(contact, w, 20, { max: 9 * u, min: 7, maxLines: 1 }) : null
  if (line && !line.ok) line = sheet.fit(contact, w, 20, { max: 9 * u, min: 7, maxLines: 3 })
  const keyH = key ? key.lines.length * key.lh + 1 : 0
  return { key, line, keyH, h: keyH + (line ? line.h : 0) }
}

export function drawFooter(sheet, f, pal, w = sheet.W - sheet.margin * 2, x = sheet.margin) {
  const y = sheet.H - sheet.margin + 0.8 - f.h
  f.key?.lines.forEach((line, r) => {
    const lastItem = line[line.length - 1]
    const off = (w - lastItem.cx - lastItem.iw) / 2
    line.forEach(it => {
      const ix = x + off + it.cx
      const iy = y + r * f.key.lh
      const mid = iy + lineHeight(f.key.size) / 2
      const c = f.key.chip
      if (it.moon) sheet.crescent(ix + c / 2, mid, c * 0.42, pal.dayStyle === 'fill' && pal.page !== '#ffffff' ? pal.headerSub : pal.moon, pal.page)
      else if (pal.dayStyle === 'tint') sheet.rect(ix, mid - c / 2, c, c, tint(it.color), { stroke: it.color })
      else sheet.rect(ix, mid - c / 2, c, c, it.color)
      sheet.draw(sheet.paragraph(it.name, w, f.key.size), ix + c + 1.2, iy, { color: pal.text })
    })
  })
  if (f.line) sheet.draw(f.line, x, y + f.keyH, { w, align: 'center', color: pal.detail })
}

export function drawDraft(sheet) {
  const { doc } = sheet
  for (let p = 1; p <= sheet.page; p++) {
    doc.setPage(p)
    doc.setGState(doc.GState({ opacity: 0.18 }))
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(Math.min(sheet.W, sheet.H) * 0.5)
    doc.setTextColor(...rgb('#c83232'))
    doc.text('DRAFT', sheet.W / 2, sheet.H / 2, { align: 'center', angle: 35 })
    doc.setGState(doc.GState({ opacity: 1 }))
  }
}
