'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import ReferenceArtwork from '@/components/ReferenceArtwork';
import { Eye, EyeOff, Loader2, Sparkles, ArrowRight } from 'lucide-react';
import { authAPI } from '@/services/api';
import { useAuthStore } from '@/store/useAuthStore';

export default function LoginPage() {
  const router = useRouter();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await authAPI.login(form);
      setAuth(data.user, data.access_token, data.refresh_token);
      router.push('/dashboard');
    } catch (err: any) {
      const detail = err.response?.data?.detail;
      if (Array.isArray(detail)) {
        setError(detail.map((d: any) => d.msg).join(', '));
      } else {
        setError(detail || 'Login failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="pine-wrap min-h-screen">
      <header className="editorial-nav">
        <Link href="/" className="editorial-wordmark">ResearchIDE</Link>
        <Link href="/#how-it-works">Product</Link><Link href="/demo">Demo</Link><Link href="/projects">Projects</Link>
        <a href="https://github.com/Tharungowdapr/Research-IDE#readme">Docs</a>
      </header>
      <div className="project-start-spread items-center py-10">
      <div className="relative z-10 w-full max-w-md">
        <div className="mb-6">
          <h1 className="workspace-title">Sign in to ResearchIDE</h1>
          <p className="mt-2 text-[var(--text-secondary)]">Continue your research and return to your projects.</p>
        </div>

        <div className="card border-[var(--border-light)]">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-lg bg-red-500/10 border border-red-500/20 px-4 py-3 text-sm text-red-400 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-red-400 flex-shrink-0" />
                {error}
              </div>
            )}

            <div>
              <label htmlFor="sign-in-email" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Email Address
              </label>
              <input
                id="sign-in-email"
                type="email"
                className="input"
                placeholder="you@example.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
                autoFocus
              />
            </div>

            <div>
              <label htmlFor="sign-in-password" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="sign-in-password"
                  type={showPassword ? 'text' : 'password'}
                  className="input pr-10"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  required
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors duration-200 cursor-pointer"
                >
                  {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn-primary w-full justify-center cursor-pointer" disabled={loading}>
              {loading ? (
                <><Loader2 size={14} className="animate-spin" /> Signing in...</>
              ) : (
                <><Sparkles size={14} /> Sign In</>
              )}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-[var(--border)] text-center">
            <p className="text-xs text-[var(--text-muted)]">
              Don&apos;t have an account?{' '}
              <Link href="/auth/register" className="text-emerald-400 hover:text-emerald-300 font-medium transition-colors duration-200">
                Create one <ArrowRight size={10} className="inline" />
              </Link>
            </p>
          </div>
        </div>
      </div>
      <ReferenceArtwork variant="notebook" />
      </div>
    </div>
  );
}
