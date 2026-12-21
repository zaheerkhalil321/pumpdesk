/** Shown above the buttons of a new contact whose phone number another contact already has. */
export function DuplicatePhoneAlert({ names, phone }: { names: string[]; phone: string }) {
  if (names.length === 0) return null;
  return (
    <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
      <p className="font-semibold">This phone number is already saved</p>
      <p className="mt-0.5">
        {names.join(', ')} already {names.length === 1 ? 'uses' : 'use'} {phone}. Add this contact anyway?
      </p>
    </div>
  );
}
