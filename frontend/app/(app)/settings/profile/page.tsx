'use client';

import { useState } from 'react';
import { useAuthStore, type PublicationProfile } from '@/store/useAuthStore';
import { authAPI } from '@/services/api';
import ReferenceArtwork from '@/components/ReferenceArtwork';

const levels = ['beginner', 'intermediate', 'advanced'];
const emptyPublication: PublicationProfile = { institution: '', department: '', publication_email: '', location: '' };
const publicationFields = [
  ['institution', 'College or institution', 200],
  ['department', 'Department or research group', 200],
  ['publication_email', 'Publication email', 254],
  ['location', 'City and country', 150],
] as const;

export default function ProfilePage() {
  const user = useAuthStore((state) => state.user);
  const [name, setName] = useState(user?.name || '');
  const [level, setLevel] = useState(user?.skill_level || 'intermediate');
  const [interests, setInterests] = useState((user?.interests || []).join(', '));
  const [publication, setPublication] = useState<PublicationProfile>(user?.publication_profile || emptyPublication);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const dirty = name.trim() !== user?.name || level !== user?.skill_level ||
    interests.trim() !== (user?.interests || []).join(', ') ||
    publicationFields.some(([field]) => publication[field].trim() !== (user?.publication_profile?.[field] || ''));

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || saving || !dirty) return;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const updated = await authAPI.updateMe({
        name: name.trim(),
        skill_level: level,
        interests: Array.from(new Set(interests.split(',').map((item) => item.trim()).filter(Boolean))),
        publication_profile: publication,
      });
      const { accessToken, refreshToken, setAuth } = useAuthStore.getState();
      if (accessToken && refreshToken) setAuth(updated, accessToken, refreshToken);
      setName(updated.name);
      setInterests((updated.interests || []).join(', '));
      setPublication(updated.publication_profile || emptyPublication);
      setMessage('Profile saved.');
    } catch {
      setError('Could not save your profile. Your changes are still here. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="workspace-content w-full min-w-0 max-w-6xl">
      <header className="pine-rule pb-4">
        <h2 className="workspace-title">Research profile</h2>
        <p className="mt-2 text-[var(--text-secondary)]">Manage your name, experience level, and research interests.</p>
      </header>
      <div className="settings-spread py-5">
        <form onSubmit={save} className="space-y-5" onChange={() => setMessage('')}>
          <div className="settings-identity">
            <span className="settings-monogram" aria-hidden="true">{user?.name?.trim().charAt(0).toUpperCase() || 'R'}</span>
            <div className="min-w-0">
              <p className="text-xl font-semibold">{user?.name || 'Researcher'}</p>
              <p className="break-all text-sm text-[var(--text-secondary)]">{user?.email}</p>
            </div>
          </div>
          <label className="block font-semibold">
            Full name
            <input className="input mt-2" autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <fieldset>
            <legend className="mb-2 font-semibold">Research experience</legend>
            <div className="settings-options">
              {!levels.includes(level) && <label><input type="radio" name="experience" checked readOnly />{level}</label>}
              {levels.map((option) => (
                <label key={option}>
                  <input type="radio" name="experience" checked={level === option} onChange={() => setLevel(option)} />
                  {option}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block font-semibold">
            Research interests
            <input className="input mt-2" value={interests} onChange={(event) => setInterests(event.target.value)}
              placeholder="Urban climate, remote sensing" aria-describedby="interests-help" />
          </label>
          <p id="interests-help" className="text-sm text-[var(--text-secondary)]">Separate topics with commas.</p>
          <fieldset className="border-t border-[var(--border)] pt-3">
            <legend className="pr-3 text-lg font-semibold">Publication details</legend>
            <p className="mb-3 text-sm text-[var(--text-secondary)]">New drafts use your name above and these optional details. Leave publication email blank to omit it from the paper.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {publicationFields.map(([field, label, maxLength]) => (
                <label key={field} className="block text-sm font-semibold">
                  {label}
                  <input className="input mt-1" type={field === 'publication_email' ? 'email' : 'text'} maxLength={maxLength}
                    value={publication[field]} onChange={(event) => setPublication({ ...publication, [field]: event.target.value })} />
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="btn-primary" disabled={saving || !dirty || !name.trim()}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            {dirty && !saving && <button type="button" className="btn-secondary" onClick={() => {
              setName(user?.name || '');
              setLevel(user?.skill_level || 'intermediate');
              setInterests((user?.interests || []).join(', '));
              setPublication(user?.publication_profile || emptyPublication);
              setError('');
            }}>Discard changes</button>}
            {message && <p role="status">{message}</p>}
          </div>
          {error && <p className="settings-notice" role="alert">{error}</p>}
        </form>
        <div className="settings-art"><ReferenceArtwork variant="notebook" /></div>
      </div>
    </div>
  );
}
