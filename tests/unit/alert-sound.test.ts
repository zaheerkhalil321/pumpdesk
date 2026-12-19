import { beforeEach, describe, expect, it, vi } from 'vitest';

/** A tiny stand-in for the browser's sound and storage. */
function fakeBrowser(state: 'running' | 'suspended') {
  const started: number[] = [];
  const store = new Map<string, string>();
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
  class FakeAudio {
    state = state;
    currentTime = 0;
    destination = {};
    resume = () => Promise.resolve();
    createGain = () => ({ gain: param(), connect: (next: unknown) => next });
    createOscillator = () => {
      const frequency = param();
      return { frequency, connect: (next: unknown) => next, start: () => started.push(frequency.value), stop: vi.fn() };
    };
  }
  vi.stubGlobal('AudioContext', FakeAudio);
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  });
  return started;
}

describe('alert sound', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
  });

  it('rings once per news, even when a second tab hears the same news', async () => {
    const started = fakeBrowser('running');
    const { alertForNews } = await import('@/lib/alert-sound');
    await alertForNews('news-1', 'bell');
    const oneBell = started.length;
    expect(oneBell).toBeGreaterThan(0);
    await alertForNews('news-1', 'bell');
    expect(started).toHaveLength(oneBell);
    await alertForNews('news-2', 'bell');
    expect(started).toHaveLength(oneBell * 2);
  });

  it('is on by default and stays silent once turned off', async () => {
    const started = fakeBrowser('running');
    const { alertForNews, isAlertSoundOn, setAlertSoundOn } = await import('@/lib/alert-sound');
    expect(isAlertSoundOn()).toBe(true);
    setAlertSoundOn(false);
    await alertForNews('news-1', 'bell');
    expect(isAlertSoundOn()).toBe(false);
    expect(started).toHaveLength(0);
  });

  it('says so when the browser does not allow sound yet', async () => {
    const started = fakeBrowser('suspended');
    const { playAlertSound } = await import('@/lib/alert-sound');
    expect(await playAlertSound('bell')).toBe(false);
    expect(started).toHaveLength(0);
  });

  it('plays a different tune when a job is finished', async () => {
    const started = fakeBrowser('running');
    const { playAlertSound } = await import('@/lib/alert-sound');
    await playAlertSound('bell');
    const bell = started.splice(0);
    await playAlertSound('done');
    expect(started.length).toBeGreaterThan(0);
    expect(started).not.toEqual(bell);
  });
});
