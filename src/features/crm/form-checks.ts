import { US_STATES } from '@/features/company/states';

const STATE_CODES = new Set(US_STATES.map((s) => s.value));

export interface AddressParts {
  line1: string;
  city: string;
  state: string;
  postalCode: string;
}

/**
 * What is wrong with a US address, by field. An empty address is fine; once any part is filled in,
 * it needs a real 2-letter state, and a ZIP (when given) must be 5 digits or ZIP+4.
 */
export function addressProblems(a: AddressParts): Partial<Record<'state' | 'postalCode', string>> {
  const problems: Partial<Record<'state' | 'postalCode', string>> = {};
  const state = a.state.trim().toUpperCase();
  const zip = a.postalCode.trim();
  const anyFilled = [a.line1, a.city, zip].some((part) => part.trim() !== '');
  if (state && !STATE_CODES.has(state)) problems.state = 'Use a US state, e.g. ME';
  else if (!state && anyFilled) problems.state = 'Add the state';
  if (zip && !/^\d{5}(-\d{4})?$/.test(zip)) problems.postalCode = 'Enter a 5-digit ZIP';
  return problems;
}

/** Index of each email that repeats an earlier one in the list (case and spaces ignored). */
export function repeatedEmails(emails: readonly string[]): number[] {
  const seen = new Set<string>();
  const repeats: number[] = [];
  emails.forEach((email, i) => {
    const key = email.trim().toLowerCase();
    if (!key) return;
    if (seen.has(key)) repeats.push(i);
    seen.add(key);
  });
  return repeats;
}
