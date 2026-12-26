import React from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import { queryClient } from '@/lib/query-client'
import { ThemeProvider } from './ThemeProvider'
import { ToastProvider } from '@/components/ui/toast'
import { DocumentProvider } from '@/context/DocumentContext'
import { AuthProvider } from '@/context/AuthContext'

interface AppProvidersProps {
  children: React.ReactNode
}

export function AppProviders({ children }: AppProvidersProps) {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="dark" storageKey="documind-theme">
        <ToastProvider>
          <AuthProvider>
            <DocumentProvider>
              <BrowserRouter>
                {children}
              </BrowserRouter>
            </DocumentProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}
