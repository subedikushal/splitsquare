'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

const TABS = [
  { href: '/home', label: 'Home', icon: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z' },
  { href: '/insights', label: 'Insights', icon: 'M4 20V10m6 10V4m6 16v-7m4 7H2' },
  { href: '/add', label: 'Add', icon: 'M12 5v14M5 12h14' },
  { href: '/groups', label: 'Groups', icon: 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6m13 9v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8' },
  { href: '/settings', label: 'Settings', icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1' },
] as const;

export function Icon({ d, className = 'size-6' }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={d} />
    </svg>
  );
}

/** Bottom tab bar. Also records the browser time zone so the server knows what "today" is. */
export function Nav({ active }: { active?: string }) {
  const pathname = usePathname();
  const current = active ?? pathname;
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    document.cookie = `tz=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax`;
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  return <NavBar current={current} />;
}

/** Inside a group the + adds to that group; everywhere else it adds a personal entry. */
function addTarget(path: string): { href: string; label: string } {
  const group = /^\/groups\/([0-9a-f-]{36})(?:\/|$)/.exec(path)?.[1];
  return group ? { href: `/groups/${group}/add`, label: 'Add to this group' } : { href: '/add', label: 'Add an entry' };
}

export function NavBar({ current }: { current: string }) {
  const add = addTarget(current);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg" aria-label="Main">
      <ul className="mx-auto flex max-w-md items-stretch justify-around px-2">
        {TABS.map((t) => {
          const on = current === t.href || current.startsWith(t.href + '/');
          if (t.href === '/add') {
            return (
              <li key={t.href} className="flex items-center">
                <Link href={add.href} aria-label={add.label} title={add.label} className="grid size-12 place-items-center rounded-full bg-ink text-bg shadow-md transition active:scale-95">
                  <Icon d={t.icon} />
                </Link>
              </li>
            );
          }
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={on ? 'page' : undefined}
                className={`flex h-16 w-16 flex-col items-center justify-center gap-1 text-[11px] font-medium ${on ? 'text-ink' : 'text-muted'}`}
              >
                <Icon d={t.icon} className="size-[22px]" />
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
