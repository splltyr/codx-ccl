import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'

if (
  typeof window !== 'undefined' &&
  (window.location.pathname === '/lite' || window.location.pathname === '/lite/')
) {
  window.location.replace('/lite/index.html' + window.location.search);
} else {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  )
}

