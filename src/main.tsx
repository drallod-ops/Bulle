import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import './styles/ui.css'
import './styles/bulle.css'
import './styles/modules.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Photo injoignable (hors connexion, retirée de l'album) : un bloc beige uni plutôt qu'une icône cassée.
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
document.addEventListener('error', (e) => {
  const img = e.target
  if (img instanceof HTMLImageElement && img.src !== BLANK) { img.src = BLANK; img.classList.add('img-missing') }
}, true)

// Service worker : ouverture sans réseau et installation sur l'écran d'accueil.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined)
  })
}
