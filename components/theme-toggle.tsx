'use client';

import { useSyncExternalStore } from 'react';
import { readTheme, saveTheme, subscribeTheme, THEMES, type Theme } from '@/lib/theme';

const LABEL: Record<Theme, string> = { system: 'Auto', light: 'Light', dark: 'Dark' };

/** System / Light / Dark segmented control for the Settings page. */
export function ThemeToggle() {
  // null on the server, where the saved choice is unknown, so no option shows as picked until hydration.
  const theme = useSyncExternalStore<Theme | null>(subscribeTheme, readTheme, () => null);

  return (
    <fieldset>
      <legend className="sr-only">Theme</legend>
      <div className="seg">
        {THEMES.map((t) => (
          <label key={t}>
            <input type="radio" name="theme" value={t} className="peer sr-only" checked={theme === t} onChange={() => saveTheme(t)} />
            <span className="seg-item peer-focus-visible:ring-2 peer-focus-visible:ring-ink/30">{LABEL[t]}</span>
          </label>
        ))}
      </div>
      <p className="mt-2 text-[12px] text-muted">Auto follows your phone’s light or dark setting.</p>
    </fieldset>
  );
}
