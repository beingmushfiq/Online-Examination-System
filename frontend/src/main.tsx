import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource/newsreader/400.css'
import '@fontsource/newsreader/500.css'
import '@fontsource/newsreader/600.css'
import './styles/tokens.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@/app/App'
import { applyStoredTheme } from '@/lib/theme/theme'

applyStoredTheme()

const rootEl = document.getElementById('root')
if (!rootEl) {
  throw new Error('Root mount element #root not found.')
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
