'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Sidebar } from '@/components/layout/Sidebar';
import { useAuthStore } from '@/store/useAuthStore';
import ErrorToast from '@/components/ErrorToast';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const writingLayout = /^\/projects\/[^/]+\/(report|orchestra|publish)(\/|$)/.test(pathname) || pathname.startsWith('/settings/');
  const [mounted, setMounted] = useState(false);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted && !isAuthenticated()) {
      router.replace('/auth/login');
    }
  }, [mounted, isAuthenticated, router]);

  if (!mounted) return null;
  if (!isAuthenticated()) return null;

  return (
    <div className="research-workspace flex min-h-screen bg-[var(--bg-primary)]">
      {!writingLayout && <Sidebar />}
      <main className={`workspace-main flex-1 min-h-screen overflow-auto ${writingLayout ? 'workspace-main--writing' : 'ml-60'}`}>
        {children}
      </main>
      <ErrorToast />
    </div>
  );
}
