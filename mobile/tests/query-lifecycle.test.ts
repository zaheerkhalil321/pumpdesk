import { onlineManager } from '@tanstack/react-query';
import { setupQueryLifecycle, serverAnswers, OFFLINE_PROBE_MS } from '@/lib/query-lifecycle';

let emit: (state: { isConnected: boolean }) => void = () => {};
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: (cb: (s: { isConnected: boolean }) => void) => {
      emit = cb;
      return () => {};
    },
  },
}));

describe('serverAnswers', () => {
  it('any answer means online, a network error means offline', async () => {
    expect(await serverAnswers('http://x', jest.fn().mockResolvedValue({ status: 401 }))).toBe(true);
    expect(await serverAnswers('http://x', jest.fn().mockRejectedValue(new TypeError('Network request failed')))).toBe(false);
    expect(await serverAnswers('', jest.fn())).toBe(false);
  });
});

describe('stuck "disconnected" network check', () => {
  const realFetch = globalThis.fetch;
  let fetchMock: jest.Mock;
  let teardown: () => void;

  beforeEach(() => {
    jest.useFakeTimers();
    fetchMock = jest.fn().mockRejectedValue(new TypeError('Network request failed'));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    teardown = setupQueryLifecycle('http://server');
  });
  afterEach(() => {
    teardown();
    globalThis.fetch = realFetch;
    jest.useRealTimers();
    onlineManager.setOnline(true);
  });

  it('goes back online when the server answers, even though NetInfo still says disconnected', async () => {
    emit({ isConnected: false });
    expect(onlineManager.isOnline()).toBe(false);

    await jest.advanceTimersByTimeAsync(OFFLINE_PROBE_MS);
    expect(fetchMock).toHaveBeenCalledWith('http://server/auth/v1/health', expect.anything());
    expect(onlineManager.isOnline()).toBe(false); // really no signal yet

    fetchMock.mockResolvedValue({ status: 200 }); // signal is back, NetInfo never told us
    await jest.advanceTimersByTimeAsync(OFFLINE_PROBE_MS);
    expect(onlineManager.isOnline()).toBe(true);

    const calls = fetchMock.mock.calls.length;
    await jest.advanceTimersByTimeAsync(OFFLINE_PROBE_MS * 3);
    expect(fetchMock.mock.calls.length).toBe(calls); // stops checking once online
  });

  it('does not check the server while NetInfo says connected', async () => {
    emit({ isConnected: true });
    await jest.advanceTimersByTimeAsync(OFFLINE_PROBE_MS * 3);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
