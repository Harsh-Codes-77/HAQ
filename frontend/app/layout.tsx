import type { Metadata } from 'next'
import { Syne, DM_Sans } from 'next/font/google'
import './globals.css'
import { ClerkProvider } from '@clerk/nextjs'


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
          {children}
        </body>
      </html>
    </ClerkProvider>
  )
}
