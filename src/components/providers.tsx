'use client'

import * as React from 'react'
import { ThemeProvider } from 'next-themes'
import { SessionProvider } from 'next-auth/react'
import { Toaster } from 'sonner'
import { useOnlineStatus } from '@/hooks/use-online-status'
import { syncOfflineQueue } from '@/lib/offline/sync'

function ServiceWorkerRegistrar() {
  React.useEffect(() => {
    if (!('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') return
    navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  }, [])
  return null
}

function OnlineSyncWatcher() {
  const online = useOnlineStatus()
  React.useEffect(() => {
    if (!online) return
    syncOfflineQueue().catch(() => undefined)
  }, [online])
  return null
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        {children}
        <Toaster position="bottom-right" richColors closeButton theme="system" />
        <ServiceWorkerRegistrar />
        <OnlineSyncWatcher />
      </ThemeProvider>
    </SessionProvider>
  )
}
