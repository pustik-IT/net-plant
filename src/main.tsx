import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import App from './App'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { queryClient } from '@/lib/query'
import { useTheme } from '@/stores/theme'
import './index.css'

function ThemedToaster() {
  const theme = useTheme((s) => s.theme)
  return <Toaster richColors position="top-right" theme={theme} />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <App />
        <ThemedToaster />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
