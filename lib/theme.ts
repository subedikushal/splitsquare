/** Light / dark theme. The choice lives in localStorage so the page can apply it before first paint. */

export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

const STORAGE_KEY = 'theme';
/** Matches --bg in app/globals.css, used for the browser's address bar and the phone's status bar. */
const BAR_COLOR = { light: '#f6f6f4', dark: '#0d0d0d' } as const;

/**
 * Runs inline in <head> before the body renders, so the page never flashes the wrong theme.
 * It sets data-theme on <html>, keeps the theme-color meta in step, and follows the device setting
 * while the choice is System. Kept as plain ES5 text because it is not bundled.
 */
export const THEME_SCRIPT = `(function(){
var K=${JSON.stringify(STORAGE_KEY)},C=${JSON.stringify(BAR_COLOR)},d=document,r=d.documentElement,m=window.matchMedia('(prefers-color-scheme: dark)');
function saved(){try{var v=localStorage.getItem(K);return v==='light'||v==='dark'?v:'system'}catch(e){return 'system'}}
function apply(){var t=saved(),dark=t==='dark'||(t==='system'&&m.matches);r.dataset.theme=dark?'dark':'light';
var meta=d.querySelector('meta[name="theme-color"]');if(!meta){meta=d.createElement('meta');meta.name='theme-color';d.head.appendChild(meta)}
meta.content=dark?C.dark:C.light}
apply();m.addEventListener('change',apply);window.addEventListener('storage',function(e){if(e.key===K)apply()});
window.__applyTheme=apply})();`;

declare global {
  interface Window {
    __applyTheme?: () => void;
  }
}

export function readTheme(): Theme {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

const CHANGE_EVENT = 'themechange';

/** Calls back when the choice changes, in this tab or another one. */
export function subscribeTheme(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) onChange();
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function saveTheme(theme: Theme): void {
  try {
    if (theme === 'system') localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage is blocked, so the choice cannot be kept; the theme stays as it is.
    return;
  }
  window.__applyTheme?.();
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
