export function Logo({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'size-7 text-[13px]' : 'size-10 text-[17px]';
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className={`${box} grid place-items-center rounded-xl bg-ink font-semibold text-bg`} aria-hidden>
        =
      </span>
      <span className={size === 'sm' ? 'text-[15px] font-semibold' : 'text-[20px] font-semibold tracking-tight'}>SplitSquare</span>
    </span>
  );
}
