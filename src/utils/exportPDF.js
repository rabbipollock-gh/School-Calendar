// Browser side of PDF export: fonts, logo, preview and download.
// The layout system and templates live in ./pdf/.
import { loadMontserrat } from './pdfFonts.js'
import { recordExport } from './sessionMetrics.js'
import { buildPDF } from './pdf/build.js'

const LOGO_PX = 500   // sharp at print size without making the file huge

/** Square, optionally round, version of the school's logo. */
export function cropLogo(src, shape = 'circle') {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const side = Math.min(img.width, img.height)
      const px = Math.min(side, LOGO_PX)
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = px
      const ctx = canvas.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      if (shape !== 'square') {
        ctx.beginPath()
        ctx.roundRect(0, 0, px, px, shape === 'circle' ? px / 2 : px * 0.15)
        ctx.clip()
      }
      // White behind transparent logos
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, px, px)
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, px, px)
      resolve(canvas.toDataURL('image/png'))
    }
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/**
 * Preview returns { dataUri, report }; download saves the file and returns { report }.
 * @param look color style: 'theme', 'light', 'bright' or 'dark'
 * @param monthIndex month to print for the monthly styles; null = all
 */
export async function exportPDF(state, { preview = false, pdfStyle = 'classic', look, paper, monthIndex = null } = {}) {
  const { schoolInfo = {}, settings = {} } = state
  const logo = schoolInfo.logo ? await cropLogo(schoolInfo.logo, settings.logoShape) : null
  const { doc, report } = await buildPDF(state, { templateId: pdfStyle, look, paper, monthIndex, logo, loadFonts: loadMontserrat })
  if (preview) return { dataUri: doc.output('datauristring'), report }
  recordExport('PDF', pdfStyle)
  const name = (schoolInfo.name || 'School').trim().replace(/[^\p{L}\p{N}]+/gu, '-')
  doc.save(`${name}-Calendar-${report.years}-${pdfStyle}.pdf`)
  return { report }
}
