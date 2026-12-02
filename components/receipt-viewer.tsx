'use client';

import { useRef, useState } from 'react';

const MIN = 1;
const MAX = 5;
const clamp = (v: number) => Math.min(MAX, Math.max(MIN, v));

/**
 * A receipt photo with Expand and Download buttons. Expanded, it fills the screen: pinch, scroll or
 * double-tap to zoom, drag to move. `onRemove` adds a Remove button, for the edit form.
 */
export function ReceiptViewer({ src, onRemove, className = '' }: { src: string; onRemove?: () => void; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; scale: number } | null>(null);

  const zoomTo = (scale: number) => setView((v) => (clamp(scale) === 1 ? { scale: 1, x: 0, y: 0 } : { ...v, scale: clamp(scale) }));
  const open = () => {
    setView({ scale: 1, x: 0, y: 0 });
    dialog.current?.showModal();
  };
  const distance = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  const onDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) pinch.current = { dist: distance(), scale: view.scale };
  };
  const onMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinch.current && pinch.current.dist > 0) {
      zoomTo((pinch.current.scale * distance()) / pinch.current.dist);
    } else if (pointers.current.size === 1 && view.scale > 1) {
      setView((v) => ({ ...v, x: v.x + e.clientX - prev.x, y: v.y + e.clientY - prev.y }));
    }
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };

  // A photo picked a moment ago is still in the browser; a saved one comes from the server as a download.
  const download = src.startsWith('blob:') ? src : `${src}?download=1`;
  const tool = 'grid size-11 place-items-center rounded-full bg-white/15 text-[20px] font-medium text-white active:bg-white/25 disabled:opacity-40';
  return (
    <>
      <div className={`space-y-2 ${className}`}>
        <button
          type="button"
          onClick={open}
          className="group relative block w-full overflow-hidden rounded-2xl bg-surface-2 ring-1 ring-[var(--ring)]"
          aria-label="Expand the receipt"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="Receipt" className="mx-auto max-h-72 w-full object-contain" />
          <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-black/60 px-3 py-1.5 text-[12px] font-medium text-white" aria-hidden>
            <ExpandIcon /> Tap to expand
          </span>
        </button>
        <div className="flex gap-2">
          <button type="button" onClick={open} className="btn-ghost h-10 flex-1 gap-1.5 text-[14px]">
            <ExpandIcon /> Expand
          </button>
          <a href={download} download="receipt.jpg" className="btn-ghost h-10 flex-1 gap-1.5 text-[14px]">
            <span aria-hidden>↓</span> Download
          </a>
          {onRemove ? (
            <button type="button" onClick={onRemove} className="btn-ghost h-10 flex-1 text-[14px] text-bad">
              Remove
            </button>
          ) : null}
        </div>
      </div>
      <dialog
        ref={dialog}
        aria-label="Receipt"
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/95 p-0 text-white backdrop:bg-black/80"
        onClose={() => pointers.current.clear()}
      >
        <div
          className="absolute inset-0 grid touch-none place-items-center overflow-hidden select-none"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onDoubleClick={() => zoomTo(view.scale > 1 ? 1 : 2.5)}
          onWheel={(e) => zoomTo(view.scale * (e.deltaY < 0 ? 1.15 : 1 / 1.15))}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt="Receipt"
            draggable={false}
            className="max-h-full max-w-full object-contain"
            style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
          />
        </div>
        <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <a href={download} download="receipt.jpg" className="inline-flex h-11 items-center gap-2 rounded-full bg-white/15 px-4 text-[14px] font-medium text-white">
            <span aria-hidden>↓</span> Download
          </a>
          <button type="button" onClick={() => dialog.current?.close()} className={tool} aria-label="Close">
            ×
          </button>
        </div>
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button type="button" className={tool} onClick={() => zoomTo(view.scale / 1.5)} disabled={view.scale <= MIN} aria-label="Zoom out">
            −
          </button>
          <button
            type="button"
            className="h-11 min-w-16 rounded-full bg-white/15 px-3 text-[13px] font-medium text-white tabular-nums"
            onClick={() => zoomTo(1)}
            aria-label="Fit to screen"
          >
            {Math.round(view.scale * 100)}%
          </button>
          <button type="button" className={tool} onClick={() => zoomTo(view.scale * 1.5)} disabled={view.scale >= MAX} aria-label="Zoom in">
            +
          </button>
        </div>
      </dialog>
    </>
  );
}

function ExpandIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M10 2h4v4M6 14H2v-4M14 2 9.5 6.5M2 14l4.5-4.5" />
    </svg>
  );
}
