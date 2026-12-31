import type { Metadata } from 'next'
import { IBM_Plex_Mono, Silkscreen } from 'next/font/google'
import type { ReactNode } from 'react'
import './globals.css'

const pixel = Silkscreen({ weight: '400', subsets: ['latin'], variable: '--pixel' })
const mono = IBM_Plex_Mono({ weight: ['400', '600'], subsets: ['latin'], variable: '--mono' })

export const metadata: Metadata = { title: 'CAS Tracker' }

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${pixel.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  )
}
