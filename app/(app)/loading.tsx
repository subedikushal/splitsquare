export default function Loading() {
  return (
    <div className="animate-pulse space-y-4 pt-2" aria-label="Loading">
      <div className="h-6 w-32 rounded-full bg-surface-2" />
      <div className="h-28 rounded-2xl bg-surface-2" />
      <div className="h-14 rounded-2xl bg-surface-2" />
      <div className="h-14 rounded-2xl bg-surface-2" />
      <div className="h-14 rounded-2xl bg-surface-2" />
    </div>
  );
}
