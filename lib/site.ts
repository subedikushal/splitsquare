/** The app's public address, for links in emails and notifications. */
export const SITE_URL = (process.env['NEXT_PUBLIC_SITE_URL'] ?? 'https://split-square.vercel.app').replace(/\/$/, '');
