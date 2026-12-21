/** An operator an order already has, by id and name. */
interface SavedOperator {
  id: string;
  name: string;
}

/**
 * The operators a job can be given to, plus the one already on it when they are no longer active.
 * Without that extra row the picker would look empty, and saving an unrelated change could take them off.
 */
export function operatorSelectOptions(
  operators: readonly { id: string; name: string; phone?: string }[],
  saved?: SavedOperator | null,
): { value: string; label: string; description?: string; badge?: string }[] {
  const active = operators.map((o) => ({ value: o.id, label: o.name, description: o.phone || undefined }));
  if (!saved || operators.some((o) => o.id === saved.id)) return active;
  return [...active, { value: saved.id, label: saved.name, badge: 'Inactive' }];
}
