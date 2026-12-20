import { mix, readable, textOn } from './sheet.js'

export const LOOKS = [
  { id: 'theme', name: 'School colors' },
  { id: 'light', name: 'Light, saves ink' },
  { id: 'bright', name: 'Bright' },
  { id: 'dark', name: 'Dark' },
]

// Colours for each look. `month(i)` is the title bar of the i-th month.
export function getPalette(id, theme) {
  const { primary, accent } = theme
  const base = {
    page: '#ffffff', header: primary, headerText: textOn(primary), headerSub: readable(accent, primary), rule: accent,
    card: '#ffffff', cardBorder: mix(primary, '#ffffff', 0.72), grid: mix(primary, '#ffffff', 0.86),
    month: () => ({ bg: primary, text: textOn(primary), sub: readable(mix(accent, '#ffffff', 0.25), primary) }),
    dowBg: mix(primary, '#ffffff', 0.92), dow: mix(primary, '#000000', 0.15), day: '#1b1b1f',
    shabbat: mix(primary, '#ffffff', 0.88), moon: readable(mix(accent, '#000000', 0.25), '#ffffff', 2),
    text: '#1b1b1f', detail: '#4b4f58', heading: readable(primary, '#ffffff', 4), dayStyle: 'fill',
  }
  if (id === 'light') {
    return {
      ...base, header: '#ffffff', headerText: readable(primary, '#ffffff', 4), headerSub: '#4b4f58',
      month: () => ({ bg: mix(primary, '#ffffff', 0.9), text: readable(primary, '#ffffff', 4), sub: '#4b4f58' }),
      dowBg: null, shabbat: '#f1f1f3', cardBorder: '#c9ccd3', grid: '#e2e4e9', dayStyle: 'tint',
    }
  }
  if (id === 'dark') {
    const ink = mix(primary, '#05070f', 0.68)
    const card = mix(primary, '#05070f', 0.42)
    return {
      ...base, page: ink, header: ink, headerText: '#ffffff', headerSub: readable(accent, ink, 4.5),
      card, cardBorder: mix(accent, ink, 0.45), grid: mix(card, '#ffffff', 0.14),
      month: () => ({ bg: accent, text: textOn(accent), sub: mix(textOn(accent), accent, 0.2) }),
      dowBg: null, dow: readable(mix(accent, '#ffffff', 0.35), card, 4.5), day: '#ffffff', shabbat: mix(card, '#ffffff', 0.12),
      moon: readable(accent, card), text: '#ffffff', detail: '#cdd5e3', heading: readable(accent, card, 4.5),
    }
  }
  if (id === 'bright') {
    const colors = ['#c8323c', '#23806f', '#b85c00', '#3a5a9b', '#6b3fa0', '#0f7c9a', '#a8326e', '#4d7c22', '#9a4b1f', '#2f6db5', '#7a3b8f', '#8a6500']
    return { ...base, monthInk: (i) => colors[i % colors.length], month: (i) => ({ bg: colors[i % colors.length], text: '#ffffff', sub: '#ffffff' }), dowBg: '#f4f4f6', dow: '#3c3f46', shabbat: '#ececf0', cardBorder: '#c9ccd3' }
  }
  return base
}
