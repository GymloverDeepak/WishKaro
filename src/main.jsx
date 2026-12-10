import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Self-hosted fonts (OFL-1.1). These only register @font-face rules; each
// script subset is downloaded the first time text needs it.
import '@fontsource-variable/outfit'
import '@fontsource-variable/noto-sans-devanagari'
import '@fontsource-variable/noto-serif-devanagari'
import '@fontsource-variable/baloo-2'
import '@/styles/index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
