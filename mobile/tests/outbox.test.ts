import { ApiError } from '../src/api/types';
import type { OperatorApi } from '../src/api/operator-api';
import { GIVE_UP_AFTER_MS, MAX_ATTEMPTS, outbox } from '../src/api/outbox';

describe('Outbox Queue', () => {
  beforeEach(async () => {
    await outbox.clear();
  });

  it('enqueues mutations and notifies subscribers', async () => {
    let capturedCount = 0;
    const unsub = outbox.subscribe((queue) => {
      capturedCount = queue.length;
    });

    await outbox.enqueue('acknowledge', 'job-101', { at: new Date().toISOString() });
    expect(capturedCount).toBe(1);

    await outbox.enqueue('record_step', 'job-101', {
      step: 'arrived_shop',
      at: new Date().toISOString(),
    });
    expect(capturedCount).toBe(2);

    expect(outbox.isPendingStep('job-101', 'arrived_shop')).toBe(true);
    expect(outbox.isPendingStep('job-101', 'departed_shop')).toBe(false);

    unsub();
  });
});

describe('Outbox clock actions', () => {
  const entry = { id: 't1', clockedInAt: '', clockedOutAt: null, breakMinutes: 0, jobId: null };
  const fakeApi = (over: Record<string, unknown> = {}) =>
    ({
      hasSession: jest.fn().mockResolvedValue(true), clockIn: jest.fn().mockResolvedValue(entry), clockOut: jest.fn().mockResolvedValue(entry), ...over }) as unknown as OperatorApi;

  beforeEach(async () => {
    await outbox.clear();
  });

  it('sends clock in and clock out in order with the tap time', async () => {
    const api = fakeApi();
    await outbox.enqueue('clock_in', '', { at: '2026-11-17T11:00:00.000Z' });
    await outbox.enqueue('clock_out', '', { at: '2026-11-17T15:00:00.000Z' });
    await outbox.processQueue(api);
    expect(api.clockIn).toHaveBeenCalledWith('2026-11-17T11:00:00.000Z');
    expect(api.clockOut).toHaveBeenCalledWith('2026-11-17T15:00:00.000Z');
    expect(outbox.getQueue()).toHaveLength(0);
  });

  it('keeps a tap that failed for lack of signal', async () => {
    const api = fakeApi({ clockIn: jest.fn().mockRejectedValue(new ApiError('offline', 'No connection.')) });
    await outbox.enqueue('clock_in', '', { at: '2026-11-17T11:00:00.000Z' });
    await outbox.processQueue(api);
    expect(outbox.getQueue()).toHaveLength(1);
  });

  it('drops a refused tap and tells the listener', async () => {
    const api = fakeApi({ clockIn: jest.fn().mockRejectedValue(new ApiError('overlaps_previous', 'x')) });
    const seen: string[] = [];
    const off = outbox.onRejected((item, error) => seen.push(`${item.action}:${error.code}`));
    await outbox.enqueue('clock_in', '', { at: '2026-11-17T11:00:00.000Z' });
    await outbox.processQueue(api);
    off();
    expect(seen).toEqual(['clock_in:overlaps_previous']);
    expect(outbox.getQueue()).toHaveLength(0);
  });
});

describe('Outbox with a stuck item', () => {
  const fakeApi = (over: Record<string, unknown> = {}) =>
    ({
      hasSession: jest.fn().mockResolvedValue(true),
      acknowledge: jest.fn().mockResolvedValue(undefined),
      recordStep: jest.fn().mockResolvedValue(undefined),
      saveTicket: jest.fn().mockRejectedValue(new ApiError('unknown', 'Something went wrong.')),
      ...over,
    }) as unknown as OperatorApi;

  beforeEach(async () => {
    await outbox.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("does not hold up other jobs, but keeps the stuck job's own order", async () => {
    const api = fakeApi();
    await outbox.enqueue('save_ticket', 'job-a', { draft: { jobId: 'job-a' } });
    await outbox.enqueue('record_step', 'job-a', { step: 'departed_site', at: '2026-12-19T10:00:00.000Z' });
    await outbox.enqueue('acknowledge', 'job-b', { at: '2026-12-19T09:00:00.000Z' });

    await outbox.processQueue(api);

    expect(api.acknowledge).toHaveBeenCalledWith('job-b', '2026-12-19T09:00:00.000Z');
    // job-a's step waits behind its own stuck ticket save.
    expect(api.recordStep).not.toHaveBeenCalled();
    expect(outbox.getQueue().map((item) => `${item.jobId}:${item.action}:${item.attempts ?? 0}`)).toEqual([
      'job-a:save_ticket:1',
      'job-a:record_step:0',
    ]);
  });

  it('waits for signal without counting it as a failed try', async () => {
    const api = fakeApi({ saveTicket: jest.fn().mockRejectedValue(new ApiError('offline', 'No connection.')) });
    await outbox.enqueue('save_ticket', 'job-a', { draft: { jobId: 'job-a' } });
    await outbox.enqueue('acknowledge', 'job-b', { at: '2026-12-19T09:00:00.000Z' });

    await outbox.processQueue(api);

    expect(api.acknowledge).not.toHaveBeenCalled();
    expect(outbox.getQueue().map((item) => item.attempts ?? 0)).toEqual([0, 0]);
  });

  it('keeps retrying a recent item, and drops an old one after enough tries', async () => {
    const api = fakeApi();
    const seen: string[] = [];
    const off = outbox.onRejected((item, error) => seen.push(`${item.action}:${error.code}`));
    await outbox.enqueue('save_ticket', 'job-a', { draft: { jobId: 'job-a' } });

    for (let round = 0; round < MAX_ATTEMPTS; round++) await outbox.processQueue(api);
    // Recent: still queued after MAX_ATTEMPTS rounds, in case the server is just down for a while.
    expect(outbox.getQueue()).toHaveLength(1);
    expect(seen).toEqual([]);

    // An hour later it gives up and tells the operator.
    const queuedAt = new Date(outbox.getQueue()[0].createdAt).getTime();
    jest.spyOn(Date, 'now').mockReturnValue(queuedAt + GIVE_UP_AFTER_MS + 1);
    await outbox.processQueue(api);
    off();

    expect(seen).toEqual(['save_ticket:unknown']);
    expect(outbox.getQueue()).toHaveLength(0);
  });
});

describe('Outbox saved on the phone', () => {
  it('keeps the taps saved last run when a new tap comes in before they are read', async () => {
    type Storage = { getItem: (key: string) => Promise<string | null>; setItem: (key: string, value: string) => Promise<void> };
    let fresh: typeof outbox | undefined;
    let AsyncStorage: Storage | undefined;
    // A fresh app run: its own outbox module and the storage it reads.
    jest.isolateModules(() => {
      const storage = require('@react-native-async-storage/async-storage');
      AsyncStorage = (storage.default ?? storage) as Storage;
      fresh = require('../src/api/outbox').outbox;
    });
    if (!fresh || !AsyncStorage) throw new Error('outbox did not load');
    const saved = [{ id: 'old-1', action: 'acknowledge', jobId: 'job-old', payload: { at: '2026-12-18T09:00:00.000Z' }, createdAt: '2026-12-18T09:00:00.000Z' }];
    await AsyncStorage.setItem('@pumpdesk/outbox', JSON.stringify(saved));

    // A tap before anything read the saved queue.
    await fresh.enqueue('acknowledge', 'job-new', { at: '2026-12-19T09:00:00.000Z' });

    expect(fresh.getQueue().map((item) => item.jobId)).toEqual(['job-old', 'job-new']);
    const stored = JSON.parse((await AsyncStorage.getItem('@pumpdesk/outbox')) ?? '[]');
    expect(stored.map((item: { jobId: string }) => item.jobId)).toEqual(['job-old', 'job-new']);
    await fresh.clear();
  });
});

describe('Outbox shared between operators', () => {
  const fakeApi = (over: Record<string, unknown> = {}) =>
    ({ hasSession: jest.fn().mockResolvedValue(true), recordStep: jest.fn().mockResolvedValue(undefined), ...over }) as unknown as OperatorApi;

  beforeEach(async () => {
    await outbox.clear();
    await outbox.setOwner('rob');
  });
  afterEach(async () => {
    await outbox.setOwner(null);
    await outbox.clear();
  });

  it("never sends one operator's taps as another, and keeps them for later", async () => {
    const api = fakeApi();
    await outbox.enqueue('record_step', 'job-1', { step: 'arrived_site', at: 'x' });
    await outbox.setOwner('dave');
    expect(outbox.getQueue()).toHaveLength(0);
    await outbox.processQueue(api);
    expect(api.recordStep).not.toHaveBeenCalled();

    await outbox.setOwner('rob');
    await outbox.processQueue(api);
    expect(api.recordStep).toHaveBeenCalledTimes(1);
  });

  it('gives taps saved before they carried a name to the login that was already here', async () => {
    await outbox.setOwner(null);
    await outbox.enqueue('clock_in', '', { at: 'x' });
    await outbox.setOwner('rob');
    expect(outbox.getQueue()).toHaveLength(0);
    await outbox.setOwner('rob', { adoptOlder: true });
    expect(outbox.getQueue()).toHaveLength(1);
  });
});

describe('Outbox when the sign-in ran out', () => {
  const step = { step: 'arrived_site', at: 'x' };
  beforeEach(() => outbox.clear());

  it('sends nothing without a working login', async () => {
    const api = { hasSession: jest.fn().mockResolvedValue(false), recordStep: jest.fn() } as unknown as OperatorApi;
    await outbox.enqueue('record_step', 'job-1', step);
    await outbox.processQueue(api);
    expect(api.recordStep).not.toHaveBeenCalled();
    expect(outbox.getQueue()).toHaveLength(1);
  });

  it.each([
    ['signed_out', [true]],
    ['forbidden', [true, false]],
  ] as const)('keeps work refused as %s because the login ended', async (code, sessions) => {
    const hasSession = jest.fn();
    sessions.forEach((value) => hasSession.mockResolvedValueOnce(value));
    const api = { hasSession, recordStep: jest.fn().mockRejectedValue(new ApiError(code, 'x')) } as unknown as OperatorApi;
    await outbox.enqueue('record_step', 'job-1', step);
    await outbox.processQueue(api);
    expect(outbox.getQueue()).toHaveLength(1);
  });

  it('still drops a tap refused for good while signed in', async () => {
    const api = {
      hasSession: jest.fn().mockResolvedValue(true),
      recordStep: jest.fn().mockRejectedValue(new ApiError('forbidden', 'x')),
    } as unknown as OperatorApi;
    await outbox.enqueue('record_step', 'job-1', step);
    await outbox.processQueue(api);
    expect(outbox.getQueue()).toHaveLength(0);
  });
});

describe('Outbox tickets', () => {
  beforeEach(() => outbox.clear());

  it('keeps one waiting draft per ticket, the newest', async () => {
    await outbox.enqueue('save_ticket', 'job-1', { draft: { comments: 'a' } });
    await outbox.enqueue('save_ticket', 'job-1', { draft: { comments: 'ab' } });
    await outbox.enqueue('save_ticket', 'job-2', { draft: { comments: 'other' } });
    await outbox.enqueue('submit_ticket', 'job-1');
    await outbox.enqueue('save_ticket', 'job-1', { draft: { comments: 'after submit' } });
    expect(outbox.getQueue().map((i) => [i.action, i.jobId, i.payload.draft?.comments])).toEqual([
      ['save_ticket', 'job-1', 'ab'],
      ['save_ticket', 'job-2', 'other'],
      ['submit_ticket', 'job-1', undefined],
      ['save_ticket', 'job-1', 'after submit'],
    ]);
  });

  it('does not change a draft that is being sent: the newer one goes after it', async () => {
    const sent: string[] = [];
    let release = () => {};
    const api = {
      hasSession: jest.fn().mockResolvedValue(true),
      saveTicket: jest.fn((draft: { comments: string }) => {
        sent.push(draft.comments);
        return sent.length === 1 ? new Promise<void>((resolve) => (release = resolve)) : Promise.resolve();
      }),
    } as unknown as OperatorApi;
    await outbox.enqueue('save_ticket', 'job-1', { draft: { comments: 'a' } });
    const round = outbox.processQueue(api);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await outbox.enqueue('save_ticket', 'job-1', { draft: { comments: 'ab' } });
    const second = outbox.processQueue(api);
    release();
    await Promise.all([round, second]);
    expect(sent).toEqual(['a', 'ab']);
    expect(outbox.getQueue()).toHaveLength(0);
  });

  it('a refused draft takes its submit with it', async () => {
    const api = {
      hasSession: jest.fn().mockResolvedValue(true),
      saveTicket: jest.fn().mockRejectedValue(new ApiError('invalid_ticket', 'x')),
      submitTicket: jest.fn(),
    } as unknown as OperatorApi;
    await outbox.enqueue('save_ticket', 'job-1', { draft: {} });
    await outbox.enqueue('submit_ticket', 'job-1');
    await outbox.processQueue(api);
    expect(api.submitTicket).not.toHaveBeenCalled();
    expect(outbox.getQueue()).toHaveLength(0);
  });
});
