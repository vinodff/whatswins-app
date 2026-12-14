import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/wdth.css'
import './index.css'
import './marketing.css'
import App from './App'

const root = document.getElementById('root')!
// Pre-built pages already played their intro animation; don't play it twice when the app takes over.
if (root.hasAttribute('data-prerendered')) document.documentElement.classList.add('no-intro')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
