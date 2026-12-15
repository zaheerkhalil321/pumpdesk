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
