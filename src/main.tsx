import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { typographie } from './services/typo'
import './index.css'
import './styles/ui.css'
import './styles/bulle.css'
import './styles/modules.css'

typographie(document.getElementById('root')!)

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

// Pas de zoom : l'iPhone peut ignorer le réglage de la page, on bloque donc aussi le geste à deux doigts.
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false })
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault() }, { passive: false })

// Appui long : pas de menu du navigateur, sauf pour copier un texte ou remplir un champ.
document.addEventListener('contextmenu', (e) => { if (!(e.target instanceof Element && e.target.closest('input, textarea, .copiable'))) e.preventDefault() })

// Service worker : ouverture sans réseau et installation sur l'écran d'accueil.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined)
  })
}
