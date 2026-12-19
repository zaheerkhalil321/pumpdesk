import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { areLiveUpdatesHeld, createRefreshGate, holdLiveUpdates, onLiveUpdatesReleased } from '@/lib/live-updates';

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

  it('never refreshes after it is stopped', () => {
    const refresh = vi.fn();
    const gate = createRefreshGate(refresh, () => true);
    gate.signal();
    gate.stop();
    vi.runAllTimers();
    expect(refresh).not.toHaveBeenCalled();
  });
});
