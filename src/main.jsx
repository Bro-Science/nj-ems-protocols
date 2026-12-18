import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './protocols.css'
import ProtocolsApp from './ProtocolsApp.jsx'
import { registerOffline } from './offline.js'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ProtocolsApp />
  </StrictMode>,
)

registerOffline()
