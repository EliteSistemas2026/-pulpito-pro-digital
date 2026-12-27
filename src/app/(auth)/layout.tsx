import { redirect } from 'next/navigation'
import { currentUserId } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await currentUserId()) redirect('/')
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#0B1F3A] px-4 py-10">
      <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-gold/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-24 h-[28rem] w-[28rem] rounded-full bg-[#1D4273]/50 blur-3xl" />
      <div className="relative z-10 w-full max-w-md">
        <div className="mb-7 flex flex-col items-center text-center">
          <img src="/brand/logo.png" alt="Púlpito Pro Digital" className="h-20 w-20 rounded-2xl object-cover shadow-xl ring-2 ring-gold/60" />
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">Púlpito Pro Digital</h1>
          <p className="mt-1 text-sm text-slate-300">Sua palavra, organizada com excelência.</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white p-6 shadow-2xl dark:bg-[#0D1C32] sm:p-8">
          {children}
        </div>
        <p className="mt-6 text-center text-xs text-slate-400">Dados privados e isolados por conta · Funciona offline</p>
      </div>
    </div>
  )
}
