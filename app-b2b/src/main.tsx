import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/noto-sans-kr/400.css'
import '@fontsource/noto-sans-kr/700.css'
import '@fontsource/noto-sans-kr/900.css'
import './styles/theme.css'
import './index.css'
import App from './App.tsx'
import { keepOffline } from './offline/keepOffline.ts'
import { stayInApp } from './stayInApp.ts'

stayInApp()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

void keepOffline()
