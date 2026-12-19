import {
  hasSpecialInstructions,
  specialInstructionLines,
  specialInstructionsSignature,
  formatEquipmentItem,
  formatEquipmentQuantity,
  splitNotes,
} from '../src/features/special-instructions';

const none = { powerLines: false, unfoldSide: null, notesForOperator: null, equipment: [] };

describe('special instructions', () => {
  it('is empty when the job has none of the four', () => {
    expect(hasSpecialInstructions(none)).toBe(false);
    expect(specialInstructionLines(none)).toEqual([]);
    expect(hasSpecialInstructions({ ...none, notesForOperator: '   ' })).toBe(false);
  });

  it('is on for any one of them', () => {
    expect(hasSpecialInstructions({ ...none, powerLines: true })).toBe(true);
    expect(hasSpecialInstructions({ ...none, unfoldSide: 'Driver side' })).toBe(true);
    expect(hasSpecialInstructions({ ...none, notesForOperator: 'Gate code 1234' })).toBe(true);
    expect(
      hasSpecialInstructions({ ...none, equipment: [{ name: 'Hose Saucers', quantity: 3, unit: 'count' }] })
    ).toBe(true);
  });

  it('lists the lines in order with units', () => {
    const lines = specialInstructionLines({
      powerLines: true,
      unfoldSide: 'Driver side',
      notesForOperator: 'Gate code 1234',
      equipment: [
        { name: '4" Hose', quantity: 150, unit: 'ft' },
        { name: 'Hose Saucers', quantity: 3, unit: 'count' },
      ],
    });
    expect(lines.map((l) => l.text)).toEqual([
      'Power lines on site',
      'Unfold: Driver side',
      'Gate code 1234',
      'Equipment: 4" Hose 150 ft, Hose Saucers 3',
    ]);
  });

  it('formats an equipment item', () => {
    expect(formatEquipmentItem({ name: '3" Pipe', quantity: 20, unit: 'm' })).toBe('3" Pipe 20 m');
  });

  it('changes the signature when the instructions change', () => {
    const a = specialInstructionsSignature({ ...none, powerLines: true });
    expect(specialInstructionsSignature({ ...none, powerLines: true })).toBe(a);
    expect(specialInstructionsSignature({ ...none, powerLines: true, unfoldSide: 'Rear' })).not.toBe(a);
  });
});

describe('splitNotes', () => {
  it('splits on sentences and typed lines', () => {
    expect(splitNotes('Set up in the driveway. Gate code 4410.\nBring the cleanout ball')).toEqual([
      'Set up in the driveway.',
      'Gate code 4410.',
      'Bring the cleanout ball',
    ]);
  });
  it('keeps decimals and lower-case follow-ons together, and drops blanks', () => {
    expect(splitNotes('Mix is 4.5 slump. use the e.g. side')).toEqual(['Mix is 4.5 slump. use the e.g. side']);
    expect(splitNotes('   ')).toEqual([]);
    expect(splitNotes(null)).toEqual([]);
  });
});

describe('formatEquipmentQuantity', () => {
  it('shows the unit for lengths and a plain number for counts', () => {
    expect(formatEquipmentQuantity({ name: 'Hose', quantity: 50, unit: 'ft' })).toBe('50 ft');
    expect(formatEquipmentQuantity({ name: 'Pads', quantity: 4, unit: 'count' })).toBe('4');
  });
});
