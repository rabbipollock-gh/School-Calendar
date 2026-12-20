import React, { useState, useEffect, useRef } from 'react'
import { exportPDF } from '../utils/exportPDF.js'
import { GROUPS, PAPERS, TEMPLATES, papersFor } from '../utils/pdf/templates.js'
import { LOOKS } from '../utils/pdf/palettes.js'
import { useCalendar } from '../context/CalendarContext.jsx'

// Renders every page of a PDF data URI to canvases using pdf.js (CDN).
// Works in all browsers including Safari — no embedded viewer required.
function PdfCanvasPreview({ dataUri }) {
  const containerRef = useRef(null)
  const [renderError, setRenderError] = useState(null)

  useEffect(() => {
    if (!dataUri || !containerRef.current) return
    let cancelled = false

    async function render() {
      setRenderError(null)
      const container = containerRef.current
      // Clear previous canvases
      while (container.firstChild) container.removeChild(container.firstChild)

      try {
        // Load pdf.js from CDN if not already loaded
        if (!window.pdfjsLib) {
          await new Promise((resolve, reject) => {
            const script = document.createElement('script')
            script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'
            script.onload = resolve
            script.onerror = reject
            document.head.appendChild(script)
          })
          window.pdfjsLib.GlobalWorkerOptions.workerSrc =
            'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
        }

        const loadingTask = window.pdfjsLib.getDocument({ url: dataUri })
        const pdf = await loadingTask.promise
        if (cancelled) return

        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
          if (cancelled) return
          const page = await pdf.getPage(pageNum)
          const viewport = page.getViewport({ scale: 2.0 })
          const canvas = document.createElement('canvas')
          canvas.width = viewport.width
          canvas.height = viewport.height
          canvas.style.width = '100%'
          canvas.style.display = 'block'
          canvas.style.marginBottom = '8px'
          canvas.style.boxShadow = '0 2px 8px rgba(0,0,0,0.15)'
          container.appendChild(canvas)
          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
        }
      } catch (err) {
        if (!cancelled) setRenderError(err.message || 'Render failed')
      }
    }

    render()
    return () => { cancelled = true }
  }, [dataUri])

  if (renderError) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gray-100 dark:bg-gray-900 p-6">
        <p className="text-red-500 text-sm text-center">⚠ Preview error: {renderError}</p>
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className="flex-1 overflow-y-auto bg-gray-200 dark:bg-gray-800 p-4"
    />
  )
}

// Small sketch of each layout, in the school's own colors
const THUMB_COLORS = { light: ['#e8ebf1', '#ffffff'], bright: ['#c8323c', '#ffffff'], dark: ['var(--color-accent)', '#141d30'] }
const BRIGHT = ['#c8323c', '#23806f', '#b85c00', '#3a5a9b', '#6b3fa0', '#0f7c9a']

function TemplateThumb({ template, look }) {
  const { thumb, landscape } = template
  const [bar, page] = THUMB_COLORS[look] || ['var(--color-primary)', '#ffffff']
  const [w, h] = landscape ? [66, 51] : [39, 51]
  const ink = look === 'dark' ? '#8fa0c0' : '#b4bac6'
  const soft = look === 'dark' ? '#22304d' : '#f1f3f7'
  const month = (x, y, mw, mh, i = 0) => (
    <g key={`m${x}-${y}`}>
      <rect x={x} y={y} width={mw} height={mh} fill={soft} />
      <rect x={x} y={y} width={mw} height={2.2} fill={look === 'bright' ? BRIGHT[i % 6] : bar} />
      <rect x={x + mw * 0.3} y={y + mh * 0.55} width={mw * 0.35} height={1.8} fill="#C0392B" />
    </g>
  )
  const lines = (x, y, lw, n, gap = 2.4) => Array.from({ length: n }, (_, i) => (
    <rect key={`l${x}-${y}-${i}`} x={x} y={y + i * gap} width={lw * (i % 3 === 1 ? 0.7 : 1)} height={1} fill={ink} />
  ))
  const grid = (cols, rows, draw) => Array.from({ length: cols * rows }, (_, i) => draw(i % cols, Math.floor(i / cols), i))
  const bodies = {
    lists: () => grid(5, 2, (c, r, i) => [month(2 + c * 12.6, 9 + r * 21, 11.4, 10, i), ...lines(3 + c * 12.6, 21 + r * 21, 9, 3)]),
    panel: () => [...grid(6, 2, (c, r, i) => month(2 + c * 10.5, 9 + r * 10.5, 9.5, 9, i)), ...grid(5, 1, c => lines(3 + c * 12.6, 32, 10, 7))],
    beside: () => [...grid(3, 4, (c, r, i) => month(2 + c * 11.4, 9 + r * 10.4, 10.2, 9, i)), ...lines(38, 10, 11, 16), ...lines(52, 10, 11, 16)],
    portrait: () => grid(2, 5, (c, r, i) => [month(2 + c * 18, 9 + r * 8.2, 8.5, 7, i), ...lines(12 + c * 18, 10 + r * 8.2, 6.5, 3)]),
    large: () => grid(1, 3, (c, r, i) => [month(2, 9 + r * 14, 16, 12.5, i), ...lines(21, 11 + r * 14, 15, 3, 3.4)]),
    list: () => [...lines(3, 11, 14, 12, 3.2), ...lines(21, 11, 14, 11, 3.2)],
    poster: () => grid(3, 4, (c, r, i) => month(2 + c * 12, 9 + r * 10.4, 11, 9.4, i)),
    planner: () => grid(1, 8, (c, r, i) => [
      <rect key={`p${r}`} x={2} y={9 + r * 5.1} width={9} height={4.4} fill={look === 'bright' ? BRIGHT[i % 6] : bar} />,
      <rect key={`q${r}`} x={12} y={9 + r * 5.1} width={52} height={1.8} fill={soft} />,
      <rect key={`r${r}`} x={16 + ((r * 13) % 38)} y={9 + r * 5.1} width={6} height={1.8} fill="#C0392B" />,
      ...lines(12, 12 + r * 5.1, 34, 1),
    ]),
    card: () => [...grid(3, 4, (c, r, i) => month(2 + c * 7, 9 + r * 10.4, 6.2, 9.4, i)), <rect key="fold" x={23.6} y={7.3} width={0.5} height={44} fill={ink} />, ...lines(25.5, 11, 11.5, 13, 3)],
    brochure: () => [...grid(2, 5, (c, r, i) => month(2 + c * 9.4, 9 + r * 8.2, 8.4, 7, i)), ...lines(25, 13, 15, 5, 3), <rect key="cover" x={44} y={0} width={22} height={51} fill={look === 'light' ? '#e8ebf1' : look === 'dark' ? '#22304d' : 'var(--color-primary)'} />, <circle key="seal" cx={55} cy={18} r={5} fill="var(--color-accent)" />, ...lines(49, 28, 12, 2, 3)],
    type: () => ['#C0392B', '#D68910', '#1A7ABF', '#7D3C98'].flatMap((c, i) => {
      const [x, y] = [2 + (i % 2) * 18, 10 + Math.floor(i / 2) * 20]
      return [<rect key={c} x={x} y={y} width={16.5} height={3} fill={c} />, ...lines(x + 1, y + 5, 14, 5, 2.6)]
    }),
    tiles: () => grid(4, 5, (c, r, i) => [
      <rect key={`t${i}`} x={2 + c * 9} y={9 + r * 8.2} width={8} height={7.4} fill={soft} />,
      <rect key={`u${i}`} x={2 + c * 9} y={9 + r * 8.2} width={8} height={2.8} fill={['#C0392B', '#1A7ABF', '#D68910', '#7D3C98', '#C0392B'][(i * 3) % 5]} />,
    ]),
    month: () => grid(5, 5, (c, r, i) => <rect key={i} x={2 + c * 7.1} y={10 + r * 8} width={6.5} height={7.4} fill={i === 12 || i === 13 ? '#C0392B' : soft} />),
    monthWide: () => grid(7, 5, (c, r, i) => <rect key={i} x={2 + c * 9} y={10 + r * 8} width={8.4} height={7.4} fill={i === 16 || i === 17 ? '#C0392B' : soft} />),
  }
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-auto shrink-0 rounded-sm shadow ring-1 ring-black/10" aria-hidden="true">
      <rect width={w} height={h} fill={page} />
      <rect width={w} height={6.5} fill={look === 'light' ? '#ffffff' : look === 'dark' ? '#141d30' : look === 'bright' ? 'var(--color-primary)' : bar} />
      <rect y={6.5} width={w} height={0.8} fill="var(--color-accent)" />
      <rect x={2} y={2.4} width={w * 0.5} height={1.8} fill={look === 'light' ? 'var(--color-primary)' : '#ffffff'} />
      {bodies[thumb]()}
    </svg>
  )
}

/** Says in plain words whether everything made it onto the page. */
function FitCheck({ report }) {
  const [open, setOpen] = useState(false)
  if (!report) return null
  const notes = [...report.problems, ...report.warnings]
  const good = notes.length === 0
  return (
    <div className={`shrink-0 px-4 py-2 text-sm border-b ${good
      ? 'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-100 dark:border-emerald-900'
      : 'bg-amber-50 text-amber-950 border-amber-300 dark:bg-amber-950 dark:text-amber-100 dark:border-amber-900'}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="font-semibold">{good ? 'Every event is on the page and nothing is cut off' : `${notes.length} ${notes.length === 1 ? 'thing needs' : 'things need'} a look`}</span>
        <span>{report.pages} {report.pages === 1 ? 'page' : 'pages'}</span>
        {report.eventText && <span>Event text {Math.round(report.eventText * 10) / 10} pt</span>}
        {!good && <button onClick={() => setOpen(!open)} className="underline font-semibold">{open ? 'Hide' : 'Show'}</button>}
      </div>
      {open && <ul className="mt-1 list-disc pl-5 max-h-40 overflow-y-auto">{notes.map(n => <li key={n}>{n}</li>)}</ul>}
    </div>
  )
}

const pill = (active) => `px-3 py-1.5 rounded-lg text-xs font-semibold transition ${active
  ? 'text-white' : 'text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600'}`
const pillStyle = (active) => (active ? { backgroundColor: 'var(--color-primary)' } : undefined)

export default function PDFPreviewModal({ onClose }) {
  const { state, academicMonths } = useCalendar()
  const [styleId, setStyleId] = useState('classic')
  const [paper, setPaper] = useState('letter')
  const [look, setLook] = useState('theme')
  const [month, setMonth] = useState(null)          // null = every month
  const [done, setDone] = useState(null)            // { state, request, dataUri, report } or { state, request, error }
  const [downloading, setDownloading] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const template = TEMPLATES.find(t => t.id === styleId)
  const papers = papersFor(template)
  const size = papers.includes(paper) ? paper : papers[0]
  const monthIndex = template.monthly ? month : null

  // The preview always follows the calendar, the template and the paper
  const request = [styleId, look, size, monthIndex, attempt].join()
  useEffect(() => {
    let cancelled = false
    exportPDF(state, { preview: true, pdfStyle: styleId, look, paper: size, monthIndex })
      .then(r => { if (!cancelled) setDone({ state, request, ...r }) })
      .catch(err => { if (!cancelled) setDone({ state, request, error: err.message || 'The preview could not be made' }) })
    return () => { cancelled = true }
  }, [state, styleId, look, size, monthIndex, request])
  const current = done?.request === request && done.state === state ? done : null
  const error = current?.error
  const result = current?.dataUri ? current : null

  const handleDownload = async () => {
    setDownloading(true)
    try {
      await exportPDF(state, { pdfStyle: styleId, look, paper: size, monthIndex })
    } catch (err) {
      alert('The PDF could not be saved: ' + err.message)
    }
    setDownloading(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-gray-50 dark:bg-gray-900">
      <div className="flex items-center justify-between gap-3 px-5 py-3 text-white shrink-0 shadow-lg" style={{ backgroundColor: 'var(--color-primary)' }}>
        <h2 className="font-bold text-base">Print or save as PDF</h2>
        <div className="flex items-center gap-2">
          <button
            onClick={handleDownload}
            disabled={downloading || !result}
            className="font-bold text-sm px-4 py-1.5 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ backgroundColor: 'var(--color-accent)', color: 'var(--color-text-on-accent, #1e3a5f)' }}
          >
            {downloading ? 'Saving…' : 'Download PDF'}
          </button>
          <button onClick={onClose} aria-label="Close" className="text-white/80 hover:text-white text-2xl leading-none px-2 transition">×</button>
        </div>
      </div>

      <div className="flex flex-col md:flex-row flex-1 overflow-hidden">
        <div className="md:w-80 max-h-[38vh] md:max-h-none shrink-0 bg-white dark:bg-gray-800 border-b md:border-b-0 md:border-r border-gray-200 dark:border-gray-700 overflow-y-auto p-3">
          {GROUPS.map(([id, title]) => (
            <section key={id} className="mb-4">
              <h3 className="text-sm font-bold text-gray-800 dark:text-gray-100 px-1 mb-2">{title}</h3>
              <div className="space-y-1.5">
                {TEMPLATES.filter(t => t.group === id).map(t => (
                  <button
                    key={t.id}
                    onClick={() => setStyleId(t.id)}
                    aria-pressed={styleId === t.id}
                    className={`w-full text-left flex items-center gap-3 rounded-lg border-2 p-2 transition ${styleId === t.id
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950'
                      : 'border-transparent hover:bg-gray-100 dark:hover:bg-gray-700'}`}
                  >
                    <span className="w-[74px] flex justify-center shrink-0"><TemplateThumb template={t} look={look} /></span>
                    <span className="min-w-0">
                      <span className="text-sm font-semibold text-gray-900 dark:text-gray-50">{t.name}</span>
                      {t.isNew && <span className="ml-1.5 text-[11px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900">New</span>}
                      <span className="block text-xs leading-snug text-gray-600 dark:text-gray-300">{t.best}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))}
          <p className="text-xs text-gray-600 dark:text-gray-300 px-1">The school colors, logo and school hours come from Settings.</p>
        </div>

        <div className="flex-1 flex flex-col overflow-hidden min-h-0">
          <div className="shrink-0 px-4 py-2 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 flex items-center gap-x-4 gap-y-2 flex-wrap">
            <div className="flex items-center gap-1.5" role="group" aria-label="Paper size">
              <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">Paper</span>
              {papers.map(p => (
                <button key={p} onClick={() => setPaper(p)} aria-pressed={size === p} className={pill(size === p)} style={pillStyle(size === p)}>{PAPERS[p].name}</button>
              ))}
            </div>
            <div className="flex items-center flex-wrap gap-1.5" role="group" aria-label="Color style">
              <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">Colors</span>
              {LOOKS.map(l => (
                <button key={l.id} onClick={() => setLook(l.id)} aria-pressed={look === l.id} className={pill(look === l.id)} style={pillStyle(look === l.id)}>{l.name}</button>
              ))}
            </div>
            {template.monthly && (
              <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300">
                Month
                <select
                  value={month ?? ''}
                  onChange={e => setMonth(e.target.value === '' ? null : Number(e.target.value))}
                  className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 px-2 py-1.5 text-xs"
                >
                  <option value="">All {academicMonths.length} months</option>
                  {academicMonths.map((m, i) => (
                    <option key={i} value={i}>{new Date(m.year, m.month, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' })}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <FitCheck report={result?.report} />
          {error ? (
            <div className="flex-1 flex items-center justify-center p-6 text-center">
              <div>
                <p className="text-red-700 dark:text-red-300 text-sm font-medium mb-2">{error}</p>
                <button onClick={() => setAttempt(a => a + 1)} className="text-sm text-blue-700 dark:text-blue-300 underline">Try again</button>
              </div>
            </div>
          ) : result ? (
            <PdfCanvasPreview dataUri={result.dataUri} />
          ) : (
            <div className="flex-1 flex items-center justify-center text-sm text-gray-700 dark:text-gray-200">Making the preview…</div>
          )}
        </div>
      </div>
    </div>
  )
}
