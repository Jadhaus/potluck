import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Account } from './Account'
import { App } from './App'
import './index.css'
import { SitPage } from './Sit'

// A plant sitter has no account, so their page never asks who's there.
const sitting = window.location.pathname === '/sit'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {sitting ? (
      <SitPage sitKey={window.location.hash.slice(1)} />
    ) : (
      <Account>
        <App />
      </Account>
    )}
  </StrictMode>,
)
