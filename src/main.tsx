import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700-italic.css'
import '@fontsource/tektur/latin-500.css'
import '@fontsource/tektur/latin-600.css'
import './index.css'
import App from './App.tsx'
import { IS_ARTIFACT } from './env'

if (IS_ARTIFACT) document.documentElement.classList.add('artifact')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
