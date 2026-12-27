import type { Metadata, Viewport } from 'next'
import '@fontsource/fraunces/latin-400.css'
import '@fontsource/fraunces/latin-400-italic.css'
import '@fontsource-variable/noto-sans-ethiopic/wght.css'
import '@fontsource-variable/inter/wght.css'
import './globals.css'
import './landing.css'
import './workspace.css'
import './reader.css'
import './reminders.css'
import './theme.css'
import './planner.css'
import './opportunities.css'
import './timeline.css'
import './account.css'
export const metadata: Metadata = {
  title: 'NoticeLens — Understand your opportunities',
  description: "Don't just read a document. Understand your opportunities.",
  manifest: '/manifest.webmanifest',
  icons: { icon: '/mark.svg', apple: '/apple-touch-icon.png' },
}
export const viewport: Viewport = {
  themeColor: '#faf9f4',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-build={process.env.NEXT_PUBLIC_NOTICE_BUILD} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try {
          const stored = localStorage.getItem('noticelens-theme')
          if (stored === 'dark' || (!stored && matchMedia('(prefers-color-scheme: dark)').matches))
            document.documentElement.dataset.theme = 'dark'
        } catch {}`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  )
}
