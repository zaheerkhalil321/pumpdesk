import { JobEquipment, OperatorJob } from '@/api/types';

type SpecialInstructionsInput = Pick<
  OperatorJob,
  'powerLines' | 'unfoldSide' | 'notesForOperator' | 'equipment'
>;

export type SpecialInstructionKind = 'powerLines' | 'unfold' | 'notes' | 'equipment';

export interface SpecialInstructionLine {
  kind: SpecialInstructionKind;
  text: string;
}

/** "4" Hose 150 ft", "Hose Saucers 3" */
export function formatEquipmentItem(item: JobEquipment): string {
  return item.unit === 'count'
    ? `${item.name} ${item.quantity}`
    : `${item.name} ${item.quantity} ${item.unit}`;
}

/** "150 ft", or a plain count ("3") for counted items. */
export function formatEquipmentQuantity(item: JobEquipment): string {
  return item.unit === 'count' ? String(item.quantity) : `${item.quantity} ${item.unit}`;
}

/**
 * Dispatch's notes as separate points: one per line they typed, and one per sentence, so a long note
 * reads as a list. "Main St. Call the super" splits after "St.", which still reads fine.
 */
export function splitNotes(notes: string | null | undefined): string[] {
  return (notes ?? '')
    .replace(/([.!?])\s+(?=[A-Z0-9])/g, '$1\n')
    .split(/\n+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/**
 * Whether dispatch put hose or pipe on the order (Equipment & supplies), so the work ticket asks how much
 * was used. "Hose Saucers" and other accessories do not count.
 */
export function hasHoseOrPipe(equipment: JobEquipment[]): boolean {
  return equipment.some((item) => /\b(hose|pipe)\b/i.test(item.name) && !/saucer/i.test(item.name));
}

/** What the operator must read before acknowledging, in the order it is shown. */
export function specialInstructionLines(job: SpecialInstructionsInput): SpecialInstructionLine[] {
  const lines: SpecialInstructionLine[] = [];
  if (job.powerLines) lines.push({ kind: 'powerLines', text: 'Power lines on site' });
  if (job.unfoldSide) lines.push({ kind: 'unfold', text: `Unfold: ${job.unfoldSide}` });
  const notes = job.notesForOperator?.trim();
  if (notes) lines.push({ kind: 'notes', text: notes });
  if (job.equipment.length > 0) {
    lines.push({
      kind: 'equipment',
      text: `Equipment: ${job.equipment.map(formatEquipmentItem).join(', ')}`,
    });
  }
  return lines;
}

export function hasSpecialInstructions(job: SpecialInstructionsInput): boolean {
  return specialInstructionLines(job).length > 0;
}

/** Changes whenever the instructions change, so a tick on old instructions no longer counts. */
export function specialInstructionsSignature(job: SpecialInstructionsInput): string {
  return JSON.stringify(specialInstructionLines(job).map((l) => l.text));
}

export const SPECIAL_INSTRUCTIONS_HINT = 'Read and check the special instructions first.';
