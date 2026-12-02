import Link from 'next/link';

export function PageHeader({ title, back, action }: { title: string; back?: string; action?: React.ReactNode }) {
  return (
    <header className="mb-5 flex min-h-11 items-center gap-2">
      {back ? (
        <Link href={back} aria-label="Back" className="-ml-2 grid size-10 place-items-center rounded-full text-ink-2 active:bg-surface-2">
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m15 18-6-6 6-6" />
          </svg>
        </Link>
      ) : null}
      <h1 className="flex-1 truncate text-[24px] font-semibold tracking-tight">{title}</h1>
      {action}
    </header>
  );
}
