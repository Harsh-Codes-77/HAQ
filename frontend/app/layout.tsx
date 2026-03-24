import type { Metadata } from 'next'
import { Syne, DM_Sans } from 'next/font/google'
import './globals.css'
import { ClerkProvider } from '@clerk/nextjs'
import { Toaster } from 'react-hot-toast'
import { Providers } from './providers'

const syne = Syne({ 
  subsets: ['latin'],
  variable: '--font-syne',
  display: 'swap',
})

const dmSans = DM_Sans({ 
  subsets: ['latin'],
  variable: '--font-dm-sans',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'HAQ | Construction Escrow Platform for India',
  description: 'HAQ holds your project funds in escrow — builders get trusted contractors, contractors get guaranteed payments. No more disputes. No more delays.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <ClerkProvider>
      <html lang="en" className={`${syne.variable} ${dmSans.variable}`}>
        <body className="font-sans bg-bg text-text antialiased selection:bg-primary/30 selection:text-primary">
          <Toaster position="top-center" toastOptions={{ style: { background: '#111110', color: '#fff', border: '1px solid rgba(255,255,255,0.1)' } }} />
          <Providers>
            {children}
          </Providers>
        </body>
      </html>
    </ClerkProvider>
  )
}
