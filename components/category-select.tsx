/** A compact category dropdown. The native menu is used, so it works with the phone's own picker and screen readers. */
export function CategorySelect({
  categories,
  value,
  onValue,
  emptyLabel,
  name,
}: {
  categories: readonly { readonly id: string; readonly label: string; readonly icon: string }[];
  value: string;
  onValue: (id: string) => void;
  /** Adds a first "none" choice with this label, for when a category is optional. */
  emptyLabel?: string;
  name?: string;
}) {
  return (
    <label className="block">
      <span className="label">Category</span>
      <span className="relative block">
        <select name={name} className="input appearance-none pr-10" value={value} onChange={(e) => onValue(e.target.value)}>
          {emptyLabel !== undefined ? <option value="">{emptyLabel}</option> : null}
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.icon} {c.label}
            </option>
          ))}
        </select>
        <svg
          viewBox="0 0 16 16"
          className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden
        >
          <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </label>
  );
}
