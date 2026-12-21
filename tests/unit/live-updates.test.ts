import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  areLiveUpdatesHeld,
  createRefreshGate,
  holdLiveUpdates,
  mustReadOnReturn,
  onLiveUpdatesReleased,
  refreshGapFor,
} from '@/lib/live-updates';

describe('live updates', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('turns a burst of signals into one refresh', () => {
    const refresh = vi.fn();
    const gate = createRefreshGate(refresh, () => true);
    gate.signal();
    gate.signal();
    gate.signal();
    expect(refresh).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(refresh).toHaveBeenCalledTimes(1);
    gate.signal();
    vi.runAllTimers();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('keeps a signal while a form is open and refreshes once the last form closes', () => {
    const refresh = vi.fn();
    const gate = createRefreshGate(refresh, () => !areLiveUpdatesHeld());
    const off = onLiveUpdatesReleased(gate.wake);
    const closeForm = holdLiveUpdates();
    const closeDialog = holdLiveUpdates();
    gate.signal();
    vi.runAllTimers();
    closeDialog();
    closeDialog();
    vi.runAllTimers();
    expect(refresh).not.toHaveBeenCalled();
    closeForm();
    vi.runAllTimers();
    expect(refresh).toHaveBeenCalledTimes(1);
    off();
  });

  it('does nothing when a form closes and nothing changed', () => {
    const refresh = vi.fn();
    const gate = createRefreshGate(refresh, () => !areLiveUpdatesHeld());
    const off = onLiveUpdatesReleased(gate.wake);
    holdLiveUpdates()();
    vi.runAllTimers();
    expect(refresh).not.toHaveBeenCalled();
    off();
  });

  it('refreshes at once after a quiet time, then keeps the gap however many signals come', () => {
    const refresh = vi.fn();
    const gate = createRefreshGate(refresh, () => true, () => 60_000);
    gate.signal();
    vi.advanceTimersByTime(300);
    expect(refresh).toHaveBeenCalledTimes(1);
    for (let second = 0; second < 59; second += 1) {
      gate.signal();
      vi.advanceTimersByTime(1_000);
    }
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1_000);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('reads a waiting change as soon as a page of orders opens', () => {
    let gap = refreshGapFor('/customers');
    const refresh = vi.fn();
    const gate = createRefreshGate(refresh, () => true, () => gap);
    gate.signal();
    vi.advanceTimersByTime(300);
    vi.advanceTimersByTime(5_000);
    gate.signal();
    vi.advanceTimersByTime(5_000);
    expect(refresh).toHaveBeenCalledTimes(1);
    gap = refreshGapFor('/schedule');
    gate.retime();
    vi.advanceTimersByTime(300);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('reads nothing on return to the tab unless signals may have been missed', () => {
    expect(mustReadOnReturn({ isConnected: true, msSinceCheck: 60_000 })).toBe(false);
    // Browsers slow a background tab's timers to about once a minute.
    expect(mustReadOnReturn({ isConnected: true, msSinceCheck: 130_000 })).toBe(false);
    expect(mustReadOnReturn({ isConnected: false, msSinceCheck: 1_000 })).toBe(true);
    expect(mustReadOnReturn({ isConnected: true, msSinceCheck: 8 * 60 * 60_000 })).toBe(true);
  });

  it('knows which pages show orders', () => {
    for (const page of ['/schedule', '/orders', '/orders/ORD-1', '/tickets']) expect(refreshGapFor(page)).toBe(2_000);
    for (const page of ['/customers', '/pumps', '/operators/1', '/ordersish']) expect(refreshGapFor(page)).toBe(60_000);
  });

  it('never refreshes after it is stopped', () => {
    const refresh = vi.fn();
    const gate = createRefreshGate(refresh, () => true);
    gate.signal();
    gate.stop();
    vi.runAllTimers();
    expect(refresh).not.toHaveBeenCalled();
  });
});
