'use client';

import { useActionState, useState } from 'react';
import { AvatarFace, PersonAvatar } from '@/components/avatar';
import { ErrorNote } from '@/components/forms';
import { saveProfile } from '@/lib/actions/personal';
import { randomAvatarSeed } from '@/lib/avatar';
import type { FormState } from '@/lib/form-state';

/** Name and picture. The picture is a generated face; shuffle for new ones, or keep the Google photo. */
export function ProfileForm({
  name,
  email,
  avatar,
  imageUrl,
  suggestions,
}: {
  name: string;
  email: string | null;
  avatar: string | null;
  imageUrl: string | null;
  /** Faces to choose from, made on the server so the first render matches. */
  suggestions: readonly string[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveProfile, undefined);
  const [n, setN] = useState(name);
  const [picked, setPicked] = useState(avatar ?? '');
  const [faces, setFaces] = useState<readonly string[]>(() => (avatar ? [avatar, ...suggestions.slice(0, 6)] : suggestions.slice(0, 7)));
  const changed = n.trim() !== name || picked !== (avatar ?? '');

  const shuffle = () => {
    const next = Array.from({ length: 7 }, randomAvatarSeed);
    setFaces(next);
    setPicked(next[0] ?? '');
  };

  return (
    <form action={action} className="space-y-5">
      <div className="flex items-center gap-4">
        <PersonAvatar name={n || name} avatar={picked || null} imageUrl={imageUrl} className="size-20 text-[26px]" />
        <div className="min-w-0">
          <p className="truncate text-[20px] font-semibold tracking-tight">{n || name}</p>
          {email ? <p className="truncate text-[13px] text-muted">{email}</p> : null}
        </div>
      </div>

      <fieldset>
        <legend className="label">Picture</legend>
        <div className="grid grid-cols-4 gap-2">
          <label className="relative cursor-pointer" title={imageUrl ? 'Your Google photo' : 'Your initials'}>
            <input type="radio" name="avatar" value="" checked={picked === ''} onChange={() => setPicked('')} className="peer sr-only" />
            <span className="grid aspect-square place-items-center rounded-2xl bg-surface-2 ring-2 ring-transparent peer-checked:ring-[var(--ink)] peer-focus-visible:ring-[var(--ink-2)]">
              <PersonAvatar name={n || name} avatar={null} imageUrl={imageUrl} className="size-12 text-[17px]" />
            </span>
            <span className="sr-only">{imageUrl ? 'Google photo' : 'Initials'}</span>
          </label>
          {faces.map((seed, i) => (
            <label key={seed} className="relative cursor-pointer">
              <input type="radio" name="avatar" value={seed} checked={picked === seed} onChange={() => setPicked(seed)} className="peer sr-only" />
              <span className="grid aspect-square place-items-center rounded-2xl bg-surface-2 ring-2 ring-transparent peer-checked:ring-[var(--ink)] peer-focus-visible:ring-[var(--ink-2)]">
                <AvatarFace seed={seed} className="size-12" />
              </span>
              <span className="sr-only">Face {i + 1}</span>
            </label>
          ))}
        </div>
        <button type="button" onClick={shuffle} className="btn-ghost mt-3 h-10 w-full text-[14px]">
          <span aria-hidden>🎲</span> Shuffle faces
        </button>
      </fieldset>

      <label className="block">
        <span className="label">Your name</span>
        <input name="name" className="input" required maxLength={40} autoComplete="name" value={n} onChange={(e) => setN(e.target.value)} />
        <span className="mt-1 block text-[12px] text-muted">This is how you show up in every group you’re in.</span>
      </label>

      <ErrorNote state={state?.error ? state : undefined} />
      <button className="btn-primary w-full" disabled={pending || !changed}>
        {pending ? 'Saving…' : changed ? 'Save profile' : 'Saved'}
      </button>
    </form>
  );
}
