import React, { useMemo } from 'react'
import { useCalendar } from '../context/CalendarContext.jsx'
import { countSchoolDays } from '../utils/schoolDays.js'
import Icon from './Icon.jsx'

const LOGO_SHAPE = { circle: 'rounded-full', rounded: 'rounded-2xl', square: 'rounded-none' }

const action = 'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-gray-200 dark:border-gray-600 text-sm font-medium text-gray-900 dark:text-gray-50 hover:bg-gray-100 dark:hover:bg-gray-700 transition'

/** "**Friday:** 1 PM" → Friday: in bold */
function BoldText({ text }) {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))
}

function Section({ title, action: button, children }) {
  return (
    <section className="px-4 py-4 border-b border-gray-200 dark:border-gray-700">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-sm font-bold text-gray-900 dark:text-gray-50">{title}</h2>
        {button}
      </div>
      {children}
    </section>
  )
}

export default function Sidebar({ onOpenCategories, onOpenSettings, onOpenHolidays, onOpenYearPlan }) {
  const { state, readOnly } = useCalendar()
  const { categories, schoolInfo, settings, events } = state
  const days = useMemo(
    () => countSchoolDays(settings.firstDayOfSchool, settings.lastDayOfSchool, events),
    [settings.firstDayOfSchool, settings.lastDayOfSchool, events]
  )

  return (
    <aside id="app-sidebar" className="hidden lg:block w-64 shrink-0 bg-white dark:bg-gray-800 border-l border-gray-200 dark:border-gray-700 overflow-y-auto">
      {/* The school's logo, large, as it was before the new look */}
      <div className="px-4 pt-5 pb-4 text-center text-white" style={{ backgroundColor: 'var(--color-primary)' }}>
        {schoolInfo.logo && (
          <img
            src={schoolInfo.logo} alt=""
            className={`mx-auto mb-3 h-20 w-20 object-cover bg-white border-2 border-white/40 shadow-lg ${LOGO_SHAPE[settings.logoShape] || LOGO_SHAPE.circle}`}
          />
        )}
        <p className="font-bold text-sm leading-snug">{schoolInfo.name || 'School name'}</p>
        <p className="text-xs mt-1 opacity-85">{(settings.academicYear || '').replace('-', '–')}{settings.hebrewYear ? ` · ${settings.hebrewYear}` : ''}</p>
      </div>
      {!readOnly && (
        <div className="p-4 space-y-2 border-b border-gray-200 dark:border-gray-700">
          {settings.plannedFrom && (
            <button onClick={onOpenYearPlan} className={`${action} !bg-blue-700 hover:!bg-blue-800 !text-white !border-blue-700`}>
              <Icon name="check" />Review suggested dates
            </button>
          )}
          <button onClick={onOpenHolidays} className={action}><Icon name="star" />Holiday suggestions</button>
        </div>
      )}

      <Section
        title="Event types"
        action={!readOnly && <button onClick={onOpenCategories} className="text-sm font-medium text-blue-700 dark:text-blue-300 hover:underline">Edit</button>}
      >
        <ul className="space-y-2">
          {categories.filter(c => c.visible && c.id !== 'rosh-chodesh').map(c => (
            <li key={c.id} className="flex items-start gap-2.5 text-sm leading-snug text-gray-800 dark:text-gray-100">
              <span className="w-4 h-4 mt-px rounded shrink-0" style={{ background: c.color }} />{c.name}
            </li>
          ))}
          <li className="flex items-start gap-2.5 text-sm leading-snug text-gray-800 dark:text-gray-100">
            <span className="w-4 h-4 mt-px shrink-0 flex items-center justify-center"><span className="w-2 h-2 rounded-full bg-amber-600 dark:bg-amber-300" /></span>Holiday or Rosh Chodesh
          </li>
        </ul>
      </Section>

      {days ? (
        <Section title="School days">
          <p className="text-gray-900 dark:text-gray-50"><span className="text-3xl font-bold">{days.student}</span> <span className="text-sm">for students</span></p>
          <p className="mt-1 text-[13px] leading-snug text-gray-600 dark:text-gray-300">
            {days.weekdays} weekdays, less {days.off} with no school{days.staff > 0 && ` and ${days.staff} for staff only`}
          </p>
        </Section>
      ) : !(settings.firstDayOfSchool || settings.lastDayOfSchool) && !readOnly && (
        <Section title="School days">
          <button onClick={onOpenSettings} className="text-left text-sm text-blue-700 dark:text-blue-300 hover:underline">Set the first and last day of school to count them</button>
        </Section>
      )}

      {schoolInfo.hours && (
        <Section title="School hours">
          <p className="text-[13px] text-gray-800 dark:text-gray-100 whitespace-pre-wrap leading-relaxed"><BoldText text={schoolInfo.hours} /></p>
        </Section>
      )}

      {(schoolInfo.address || schoolInfo.phone || schoolInfo.fax) && (
        <div className="px-4 py-4 text-[13px] leading-relaxed text-gray-600 dark:text-gray-300">
          {schoolInfo.address && <p>{schoolInfo.address}</p>}
          {schoolInfo.phone && <p>Phone {schoolInfo.phone}</p>}
          {schoolInfo.fax && <p>Fax {schoolInfo.fax}</p>}
        </div>
      )}
    </aside>
  )
}
