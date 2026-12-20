import { StrictMode, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './utils/errorLog.js'
import App from './App.jsx'
import { CalendarProvider } from './context/CalendarContext.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { getSchoolCode } from './utils/schoolCode.js'

const onHashChange = (callback) => {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

// The calendar's identity lives in the URL hash. Remount when it changes, so one
// calendar's events can never stay on screen under another calendar's name.
function CurrentCalendar() {
  const id = useSyncExternalStore(onHashChange, getSchoolCode)
  return (
    <CalendarProvider key={id ?? 'default'}>
      <App />
    </CalendarProvider>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <CurrentCalendar />
    </AuthProvider>
  </StrictMode>,
)
