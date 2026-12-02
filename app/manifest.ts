import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'SplitSquare',
    short_name: 'SplitSquare',
    description: 'Track your money and split costs with friends.',
    id: '/',
    start_url: '/home',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f6f6f4',
    theme_color: '#f6f6f4',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Add expense', short_name: 'Expense', url: '/add?kind=expense', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
      { name: 'Add income', short_name: 'Income', url: '/add?kind=income', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
      { name: 'Groups', url: '/groups', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
      { name: 'Insights', url: '/insights', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
    ],
  };
}
