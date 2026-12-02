import type { Metadata, Viewport } from 'next';
import { ClerkProvider } from '@clerk/nextjs';
import { THEME_SCRIPT } from '@/lib/theme';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'SplitSquare', template: '%s · SplitSquare' },
  description: 'Track your money and split costs with friends.',
  applicationName: 'SplitSquare',
  appleWebApp: { capable: true, title: 'SplitSquare', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  // theme-color is set by THEME_SCRIPT, since it follows the in-app theme choice and not only the device.
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The theme script sets data-theme on <html> before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-dvh antialiased">
        <ClerkProvider
          appearance={{
            variables: {
              borderRadius: '0.9rem',
              fontFamily: 'system-ui, -apple-system, sans-serif',
              // Follow the app's theme tokens so the sign-in card matches light and dark.
              colorBackground: 'var(--surface)',
              colorForeground: 'var(--ink)',
              colorMutedForeground: 'var(--ink-2)',
              colorMuted: 'var(--surface-2)',
              colorPrimary: 'var(--ink)',
              colorPrimaryForeground: 'var(--bg)',
              colorInput: 'var(--surface-2)',
              colorInputForeground: 'var(--ink)',
              colorNeutral: 'var(--ink)',
              colorBorder: 'var(--line)',
              colorDanger: 'var(--expense-ink)',
              colorSuccess: 'var(--income-ink)',
            },
          }}
          localization={{ signIn: { start: { title: 'Sign in to SplitSquare', titleCombined: 'Sign in to SplitSquare', subtitle: 'Welcome! Continue with Google to get started.', subtitleCombined: 'Welcome! Continue with Google to get started.' } } }}
          signInUrl="/sign-in"
          signInFallbackRedirectUrl="/home"
          afterSignOutUrl="/"
        >
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
