import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'NeuroTwin — AI Digital Twin for Hiring',
  description: 'Turn your resume into a verified AI voice clone that interviews for you 24/7. By Eklavya & Team Samarth.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="scanlines">{children}</body>
    </html>
  )
}
