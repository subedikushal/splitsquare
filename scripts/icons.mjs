// Renders the app icons into public/ with next/og. Run: node scripts/icons.mjs
import { writeFile } from 'node:fs/promises';
import { createElement as h } from 'react';
import { ImageResponse } from 'next/og.js';

function icon(size, { maskable = false } = {}) {
  const pad = maskable ? size * 0.2 : 0;
  const inner = size - pad * 2;
  const bar = { width: inner * 0.42, height: inner * 0.085, borderRadius: inner * 0.05, background: '#f6f6f4' };
  return new ImageResponse(
    h('div', { style: { width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0b0b0b', borderRadius: maskable ? 0 : size * 0.22 } },
      h('div', { style: { display: 'flex', flexDirection: 'column', gap: inner * 0.11 } }, h('div', { style: bar }), h('div', { style: bar }))),
    { width: size, height: size },
  );
}

const jobs = [
  ['public/icon-192.png', icon(192)],
  ['public/icon-512.png', icon(512)],
  ['public/icon-maskable-512.png', icon(512, { maskable: true })],
  ['public/apple-touch-icon.png', icon(180, { maskable: true })],
  ['app/icon.png', icon(64)],
];
for (const [file, res] of jobs) await writeFile(file, Buffer.from(await res.arrayBuffer()));
console.log('icons written');
