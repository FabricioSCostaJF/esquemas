import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { Socorro } from './Socorro'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Socorro>
      <App />
    </Socorro>
  </StrictMode>,
)
