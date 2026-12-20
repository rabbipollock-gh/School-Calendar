import React, { useEffect, useRef, useState } from 'react'
import Icon from './Icon.jsx'

/** A button that opens a list. Closes on a choice, a click elsewhere, or Escape. */
export default function Menu({ label, title, icon, className, children, width = 'w-64' }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  useEffect(() => {
    if (!open) return
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus() } }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
  }, [open])
  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label={title || label} title={title} className={className}>
        <Icon name={icon} />
        {label && <span className="hidden lg:inline">{label}</span>}
        {label && <Icon name="down" size={14} className="hidden lg:inline" />}
      </button>
      {open && (
        <div
          onClick={e => { if (e.target.closest('button, a')) setOpen(false) }}
          className={`absolute right-0 top-full mt-2 ${width} max-h-[80vh] overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-50 shadow-2xl p-1.5 z-50`}
        >
          {children}
        </div>
      )}
    </div>
  )
}

const row = 'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-700 transition'

export function MenuItem({ icon, children, note, href, className = '', ...props }) {
  const Tag = href ? 'a' : 'button'
  return (
    <Tag href={href} className={`${row} ${className}`} {...props}>
      <Icon name={icon} className="text-gray-600 dark:text-gray-300" />
      <span className="min-w-0">{children}{note && <span className="block text-xs text-gray-600 dark:text-gray-300">{note}</span>}</span>
    </Tag>
  )
}

export function MenuHeading({ children }) {
  return <p className="px-3 pt-2.5 pb-1 text-xs font-semibold text-gray-600 dark:text-gray-300">{children}</p>
}
