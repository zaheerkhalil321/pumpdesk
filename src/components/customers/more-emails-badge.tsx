/** "+2" next to a customer's first email when they have more; hover shows the others. */
export function MoreEmailsBadge({ emails }: { emails: readonly string[] }) {
  if (emails.length === 0) return null;
  const list = emails.join(', ');
  return (
    <span
      title={list}
      aria-label={`${emails.length} more ${emails.length === 1 ? 'email' : 'emails'}: ${list}`}
      className="inline-flex h-5 shrink-0 items-center rounded-full border border-brand/20 bg-brand-light px-1.5 text-[11px] font-semibold text-brand"
    >
      +{emails.length}
    </span>
  );
}
