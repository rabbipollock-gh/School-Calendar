// Measured drawing surface for the PDF templates.
//
// Templates never guess whether words fit. They ask the Sheet to measure, choose the
// largest size that fits, and draw. Every line of text is recorded so report() can prove
// that nothing is cut off, overlapping, too small, or missing.

export const PT = 25.4 / 72          // one point in mm
const LINE = 1.2                     // line height as a multiple of font size
const ASCENT = 0.74                  // baseline offset from the top of a line
const SAFE_EDGE = 5                  // mm most office printers cannot print
export const MIN_TEXT = 6.5          // pt: nothing is ever printed smaller than this

export const lineHeight = (size) => size * PT * LINE

// ── Colour helpers ────────────────────────────────────────────────────────
export function rgb(hex) {
  const h = String(hex || '#999999').replace('#', '')
  const full = h.length === 3 ? [...h].map(c => c + c).join('') : h.padEnd(6, '9')
  const n = [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16))
  return n.some(Number.isNaN) ? [153, 153, 153] : n
}
export const mix = (a, b, t) => {
  const [x, y] = [rgb(a), rgb(b)]
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
const luminance = (hex) => {
  const [r, g, b] = rgb(hex).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
/** White or near-black, whichever reads better on this background. */
export const textOn = (bg) => (contrast('#ffffff', bg) >= 3.6 ? '#ffffff' : '#1b1b1f')
/** `color` if it is readable on `bg`, otherwise black/white. */
export const readable = (color, bg, min = 3) => (contrast(color, bg) >= min ? color : textOn(bg))

// ── Text the built-in PDF fonts can print ─────────────────────────────────
const PRINTABLE = /[^\u0020-\u007E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/g
export const cleanText = (s) => String(s ?? '')
  .replace(/\*\*/g, '').replace(/[\u2010-\u2012]/g, '-').replace(/\s*\n\s*/g, ' ')
  .replace(PRINTABLE, '').replace(/ {2,}/g, ' ').trim()
/** Letters (not emoji) that the fonts cannot print, e.g. Hebrew. */
export const unprintable = (s) => (String(s ?? '').match(/\p{L}/gu) || []).filter(c => c.replace(PRINTABLE, '') === '').join('')

export class Sheet {
  constructor(doc, { titleFont = 'helvetica' } = {}) {
    this.doc = doc
    this.fonts = { body: ['helvetica', 'normal'], bold: ['helvetica', 'bold'], title: [titleFont, 'bold'], subtitle: [titleFont, 'normal'] }
    this.cache = new Map()
    this.boxes = []
    this.problems = []
    this.covered = new Set()
    this.page = 1
  }

  /** Page margin; posters get a wider one. */
  get margin() { return 7 * Math.max(1, Math.min(this.W, this.H) / 300) }
  get W() { return this.doc.internal.pageSize.getWidth() }
  get H() { return this.doc.internal.pageSize.getHeight() }

  newPage() { this.doc.addPage(); this.page++ }

  // ── Measuring ───────────────────────────────────────────────────────────
  width(text, font, size) {
    const key = font + '|' + text
    if (!this.cache.has(key)) {
      this.doc.setFont(...this.fonts[font])
      // jsPDF measures with kerning but prints without it, so ask for the printed width
      this.cache.set(key, this.doc.getStringUnitWidth(text, { font: this.doc.getFont(), fontSize: 1, doKerning: false }) * PT)
    }
    return this.cache.get(key) * size
  }

  /**
   * Wrap text into lines. `runs` is a string or [{ text, font, color }].
   * A non-breaking space keeps words together; \u200B allows a break without a space.
   */
  paragraph(runs, maxW, size, font = 'body') {
    const list = (typeof runs === 'string' ? [{ text: runs }] : runs).filter(r => r.text)
    const lines = []
    let line = { parts: [], w: 0 }
    let ok = true
    for (const run of list) {
      const f = run.font || font
      const space = this.width(' ', f, size)
      const words = cleanText(run.text.replace(/\u200B/g, ' \u00A6').replace(/(\d) ([ap]m)\b/gi, '$1\u00A0$2')).split(/ +/).filter(Boolean)
      for (const raw of words) {
        const glued = raw[0] === '\u00A6'
        const word = raw.replace('\u00A6', '').replace(/\u00A0/g, ' ')
        const w = this.width(word, f, size)
        if (w > maxW + 0.01) ok = false
        const gap = line.parts.length && !glued ? space : 0
        if (line.parts.length && line.w + gap + w > maxW + 0.01) {
          lines.push(line)
          line = { parts: [], w: 0 }
        }
        const x = line.parts.length ? line.w + gap : 0
        const last = line.parts[line.parts.length - 1]
        if (last && last.font === f && last.color === run.color) last.text += (glued ? '' : ' ') + word
        else line.parts.push({ text: word, font: f, color: run.color, x })
        line.w = x + w
      }
    }
    if (line.parts.length) lines.push(line)
    return { lines, size, ok, h: lines.length * lineHeight(size), w: Math.max(0, ...lines.map(l => l.w)) }
  }

  /** Largest size from max down to min at which the text fits the box. */
  fit(runs, w, h, { font = 'body', max = 12, min = MIN_TEXT, maxLines = 99 } = {}) {
    let p
    for (let s = max; s >= min - 0.001; s -= 0.25) {
      p = this.paragraph(runs, w, s, font)
      if (p.ok && p.h <= h + 0.01 && p.lines.length <= maxLines) return p
    }
    p = this.paragraph(runs, w, min, font)
    p.ok = false
    return p
  }

  // ── Drawing ─────────────────────────────────────────────────────────────
  draw(p, x, y, { color = '#1b1b1f', align = 'left', w = p.w } = {}) {
    const lh = lineHeight(p.size)
    p.lines.forEach((line, i) => {
      const x0 = align === 'center' ? x + (w - line.w) / 2 : align === 'right' ? x + w - line.w : x
      const top = y + i * lh
      const base = top + p.size * PT * ASCENT + (lh - p.size * PT) / 2
      for (const part of line.parts) {
        this.doc.setFont(...this.fonts[part.font])
        this.doc.setFontSize(p.size)
        this.doc.setTextColor(...rgb(part.color || color))
        this.doc.text(part.text, x0 + part.x, base)
      }
      this.boxes.push({
        page: this.page, size: p.size, text: line.parts.map(q => q.text).join(' '),
        x0, x1: x0 + line.w, y0: base - p.size * PT * 0.7, y1: base + p.size * PT * 0.18,
      })
    })
    if (!p.ok) this.problem(`"${p.lines.map(l => l.parts.map(q => q.text).join(' ')).join(' ')}" does not fit its space`)
    return y + p.h
  }

  /** Fit text into a box and draw it, vertically centred. */
  textIn(runs, x, y, w, h, { color, align = 'left', ...fit } = {}) {
    const p = this.fit(runs, w, h, fit)
    if (p.lines.length) this.draw(p, x, y + (h - p.h) / 2, { color, align, w })
    return p
  }

  rect(x, y, w, h, fill, { r = 0, stroke, lw = 0.2 } = {}) {
    if (fill) this.doc.setFillColor(...rgb(fill))
    if (stroke) { this.doc.setDrawColor(...rgb(stroke)); this.doc.setLineWidth(lw) }
    const mode = fill && stroke ? 'FD' : fill ? 'F' : 'S'
    if (r) this.doc.roundedRect(x, y, w, h, r, r, mode)
    else this.doc.rect(x, y, w, h, mode)
  }

  line(x0, y0, x1, y1, color, lw = 0.2) {
    this.doc.setDrawColor(...rgb(color))
    this.doc.setLineWidth(lw)
    this.doc.line(x0, y0, x1, y1)
  }

  crescent(x, y, r, color, bg) {
    this.doc.setFillColor(...rgb(color))
    this.doc.circle(x, y, r, 'F')
    this.doc.setFillColor(...rgb(bg))
    this.doc.circle(x + r * 0.5, y - r * 0.2, r * 0.82, 'F')
  }

  // ── Proof ───────────────────────────────────────────────────────────────
  problem(message) { if (!this.problems.includes(message)) this.problems.push(message) }
  cover(ids) { ids.forEach(id => this.covered.add(id)) }

  /** Check everything that was drawn. `expected` maps event id → readable name. */
  report(expected = new Map()) {
    const problems = [...this.problems]
    const missing = [...new Set([...expected].filter(([id]) => !this.covered.has(id)).map(([, name]) => name))]
    missing.forEach(name => problems.push(`"${name}" is not on the page`))
    for (const b of this.boxes) {
      if (b.x0 < SAFE_EDGE - 0.2 || b.y0 < SAFE_EDGE - 0.2 || b.x1 > this.W - SAFE_EDGE + 0.2 || b.y1 > this.H - SAFE_EDGE + 0.2) {
        problems.push(`"${b.text}" is too close to the edge of page ${b.page}`)
      }
      if (b.size < MIN_TEXT - 0.01) problems.push(`"${b.text}" is too small to read`)
    }
    for (let i = 0; i < this.boxes.length; i++) {
      for (let j = i + 1; j < this.boxes.length; j++) {
        const [a, b] = [this.boxes[i], this.boxes[j]]
        if (a.page === b.page && Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.15 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.15) {
          problems.push(`"${a.text}" and "${b.text}" overlap on page ${a.page}`)
        }
      }
    }
    return {
      ok: problems.length === 0, problems, pages: this.page,
      events: new Set(expected.values()).size - missing.length,
      smallest: Math.min(...this.boxes.map(b => b.size)),
      eventText: this.eventText ?? null,
    }
  }
}
