'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const settings = [
  ['/settings/profile', 'Profile'],
  ['/settings/llm', 'AI providers'],
  ['/settings/system', 'System'],
];

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <>
      <header className="writing-header">
        <Link href="/dashboard" className="editorial-wordmark">ResearchIDE</Link>
        <nav aria-label="Workspace"><Link href="/projects">Projects</Link><Link href="/settings/llm" aria-current="location">Settings</Link></nav>
      </header>
      <div className="settings-editorial">
        <aside className="manuscript-outline">
          <h1 className="text-2xl font-semibold">Settings</h1>
          <nav aria-label="Settings pages" className="mt-4">
            {settings.map(([href, label]) => <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}>{label}</Link>)}
          </nav>
        </aside>
        {children}
      </div>
    </>
  );
}
