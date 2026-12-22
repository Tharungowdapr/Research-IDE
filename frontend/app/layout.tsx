import type { Metadata } from 'next';
import '@fontsource-variable/crimson-pro';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@fontsource-variable/jetbrains-mono';
import './globals.css';
import './pine.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: 'ResearchIDE — AI-Powered Research Platform',
  description:
    'From idea to research paper. ResearchIDE helps students and researchers automate literature review, gap analysis, idea generation, and paper writing with AI.',
  keywords: ['research', 'AI', 'academic', 'paper writing', 'literature review', 'gap analysis'],
  openGraph: {
    title: 'ResearchIDE — AI-Powered Research Platform',
    description: 'From idea to research paper with AI-powered workflow automation.',
    type: 'website',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased" style={{ fontFamily: 'var(--font-body), system-ui, sans-serif' }}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
