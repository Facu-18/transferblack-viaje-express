export function Spinner({ label }: { label: string }) {
  return (
    <span role="status" className="flex items-center gap-3 text-sm text-ash">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-charcoal border-t-gold" aria-hidden="true" />
      {label}
    </span>
  );
}
