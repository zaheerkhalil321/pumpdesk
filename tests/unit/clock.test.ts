import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createSharedClock } from '@/lib/clock';

describe('createSharedClock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-12T12:00:42.300Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('ticks as the new minute starts, not a minute after it was opened', () => {
    const clock = createSharedClock(60_000);
    const listener = vi.fn();
    clock.subscribe(listener);
    expect(clock.getNow()).toBe(Date.parse('2026-12-12T12:00:00Z'));

    vi.advanceTimersByTime(17_000);
    expect(listener).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(clock.getNow()).toBe(Date.parse('2026-12-12T12:01:00Z'));

    vi.advanceTimersByTime(60_000);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('runs one timer for all listeners and stops it with the last one', () => {
    const clock = createSharedClock(1_000);
    const stopFirst = clock.subscribe(vi.fn());
    const second = vi.fn();
    const stopSecond = clock.subscribe(second);
    expect(vi.getTimerCount()).toBe(1);

    stopFirst();
    vi.advanceTimersByTime(3_000);
    expect(second).toHaveBeenCalledTimes(3);
    stopSecond();
    expect(vi.getTimerCount()).toBe(0);
  });
});
