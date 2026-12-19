import { hasHoseOrPipe } from '../src/features/special-instructions';

const item = (name: string) => ({ name, quantity: 1, unit: 'ft' as const });

describe('hasHoseOrPipe', () => {
  it('is true for hose or pipe on the order', () => {
    expect(hasHoseOrPipe([item('4" Hose')])).toBe(true);
    expect(hasHoseOrPipe([item('3" Pipe')])).toBe(true);
  });
  it('is false for no equipment or only accessories', () => {
    expect(hasHoseOrPipe([])).toBe(false);
    expect(hasHoseOrPipe([item('Hose Saucers')])).toBe(false);
    expect(hasHoseOrPipe([item('CopyWins')])).toBe(false);
  });
});
