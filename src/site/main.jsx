import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// The landing page only needs the UI font; the editor (/app/) loads the rest.
import '@fontsource-variable/outfit'
import '@/styles/index.css'
import { LandingPage } from './LandingPage.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LandingPage />
  </StrictMode>,
)
