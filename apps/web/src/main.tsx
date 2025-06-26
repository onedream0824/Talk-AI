import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { SessionContextProvider } from '@supabase/auth-helpers-react'
import './index.css'
import App from './App.tsx'
import { supabase } from './lib/supabase'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SessionContextProvider
      supabaseClient={supabase}
      initialSession={null}
    >
      <App />
    </SessionContextProvider>
  </StrictMode>,
)
