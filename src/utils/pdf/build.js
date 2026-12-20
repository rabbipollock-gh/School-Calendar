import { jsPDF } from 'jspdf'
import { getTheme } from '../themeUtils.js'
import { buildModel } from './model.js'
import { getPalette } from './palettes.js'
import { drawDraft } from './parts.js'
import { Sheet } from './sheet.js'
import { PAPERS, TEMPLATES, papersFor } from './templates.js'

export const getTemplate = (id) => TEMPLATES.find(t => t.id === id) || TEMPLATES[0]

/**
 * Build one PDF. Returns the document and a report proving what was printed.
 * @param loadFonts async (doc) => boolean, registers Montserrat
 */
export async function buildPDF(state, { templateId, look = 'theme', paper, monthIndex = null, logo = null, loadFonts } = {}) {
  const template = getTemplate(templateId)
  const size = papersFor(template).includes(paper) ? paper : papersFor(template)[0]
  const { mm, scale } = PAPERS[size]
  const doc = new jsPDF({ orientation: template.landscape ? 'landscape' : 'portrait', unit: 'mm', format: mm, compress: true })
  const titleFont = loadFonts && await loadFonts(doc) ? 'Montserrat' : 'helvetica'
  const { settings = {} } = state
  const sheet = new Sheet(doc, { titleFont })
  const model = buildModel(state)
  sheet.months = model.months
  const pal = getPalette(look, getTheme(settings.theme, settings.customPrimary, settings.customAccent))
  const u = scale || mm[0] / PAPERS.letter.mm[0]   // bigger paper, bigger type
  const only = template.monthly ? monthIndex : null

  template.draw(sheet, model, pal, { u, logo, only, ...template.options?.(u) })
  if (model.draft) drawDraft(sheet)

  const expected = only == null
    ? model.expected
    : new Map([...model.expected].filter(([id]) => id.startsWith(model.months[only].prefix)))
  const report = sheet.report(expected)
  return { doc, report: { ...report, warnings: model.warnings, paper: size, years: model.years.replace('–', '-') } }
}
