import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { OverlayApp } from './overlay/overlay-app.tsx'
import './index.css'

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <OverlayApp />
    </StrictMode>,
)
