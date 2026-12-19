import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError, JobStep, WorkTicketDraft } from './types';
import { PERMANENT_ERROR_CODES } from './supabase-errors';
import { OperatorApi } from './operator-api';

export type OutboxActionType =
  | 'acknowledge'
  | 'record_step'
  | 'undo_step'
  | 'edit_step_time'
  | 'save_ticket'
  | 'submit_ticket'
  | 'clock_in'
  | 'clock_out';

export interface OutboxItem {
  id: string; // client UUID
  action: OutboxActionType;
  jobId: string;
  /** Whose tap it is. Only that operator's login may send it: phones and tablets get shared. */
  employeeId?: string;
  payload: any;
  createdAt: string;
  /** Rounds this item failed for a reason other than no signal. Missing on items queued before. */
  attempts?: number;
}

const STORAGE_KEY = '@pumpdesk/outbox';

/**
 * An item that failed this many rounds (with signal) and is older than GIVE_UP_AFTER_MS is dropped and
 * the operator is told. Both, so a short server outage cannot throw away taps that would go through later.
 */
export const MAX_ATTEMPTS = 5;
export const GIVE_UP_AFTER_MS = 60 * 60 * 1000;

/** Items for the same job, or the time clock, go out in the order they were tapped. */
function queueKeyOf(item: OutboxItem): string {
  return item.jobId || 'time-clock';
}

// Every operator's items on this phone. Screens and sending only ever see the signed-in one's.
let memoryQueue: OutboxItem[] = [];
let owner: string | undefined;
let processing: Promise<void> | null = null;
/** The item being sent right now: its content must not change under it. */
let sendingId: string | null = null;
// Reading the saved queue happens once per app run; every screen that asks waits for the same read.
let loading: Promise<void> | null = null;
const listeners = new Set<(queue: OutboxItem[]) => void>();

const isOwn = (item: OutboxItem) => item.employeeId === owner;
const ownQueue = () => memoryQueue.filter(isOwn);

function notifyListeners() {
  listeners.forEach((fn) => fn(ownQueue()));
}

/** Called when the server refuses a queued action for good (it is dropped from the queue). */
type RejectedListener = (item: OutboxItem, error: ApiError) => void;
const rejectedListeners = new Set<RejectedListener>();

export const outbox = {
  /** Loads the queue saved on the phone. Safe to call from every screen: it reads storage only once. */
  init(): Promise<void> {
    loading ??= (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          // Taps queued while storage was being read stay, after the saved ones.
          const saved: OutboxItem[] = JSON.parse(raw);
          const savedIds = new Set(saved.map((item) => item.id));
          memoryQueue = [...saved, ...memoryQueue.filter((item) => !savedIds.has(item.id))];
          notifyListeners();
        }
      } catch {
        // A broken saved queue is left behind; new taps still queue and send.
      }
    })();
    return loading;
  },

  /**
   * Says who is signed in (null for nobody). Another operator's unsent work stays on the phone, unseen and
   * unsent, until they sign in here again. `adoptOlder` is for the login that was already here at launch:
   * items saved before they carried a name are theirs.
   */
  async setOwner(employeeId: string | null, { adoptOlder = false } = {}): Promise<void> {
    owner = employeeId ?? undefined;
    await outbox.init();
    if (employeeId && adoptOlder && memoryQueue.some((item) => !item.employeeId)) {
      memoryQueue = memoryQueue.map((item) => (item.employeeId ? item : { ...item, employeeId }));
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(memoryQueue));
    }
    notifyListeners();
  },

  /** The signed-in operator's unsent taps, oldest first. */
  getQueue(): OutboxItem[] {
    return ownQueue();
  },

  /** Hear about actions the server refused for good, so the operator can be told. */
  onRejected(listener: RejectedListener): () => void {
    rejectedListeners.add(listener);
    return () => rejectedListeners.delete(listener);
  },

  subscribe(listener: (queue: OutboxItem[]) => void): () => void {
    listeners.add(listener);
    listener(ownQueue());
    return () => listeners.delete(listener);
  },

  isPendingStep(jobId: string, step: JobStep): boolean {
    return ownQueue().some(
      (item) =>
        item.jobId === jobId &&
        item.action === 'record_step' &&
        item.payload?.step === step
    );
  },

  async enqueue(
    action: OutboxActionType,
    jobId: string,
    payload: any = {}
  ): Promise<OutboxItem> {
    // Never write the queue before the saved one is read, or the saved taps would be overwritten.
    await outbox.init();

    // A newer draft of the same ticket replaces the one still waiting, so typing offline does not pile up
    // copies (each with its photo). Only the last thing queued for the job: a submit in between stays in order.
    const last = ownQueue().filter((queued) => queued.jobId === jobId).pop();
    if (action === 'save_ticket' && last?.action === 'save_ticket' && last.id !== sendingId) {
      const newer: OutboxItem = { ...last, payload };
      memoryQueue = memoryQueue.map((queued) => (queued.id === last.id ? newer : queued));
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(memoryQueue));
      notifyListeners();
      return newer;
    }

    const item: OutboxItem = {
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      action,
      jobId,
      ...(owner ? { employeeId: owner } : {}),
      payload,
      createdAt: new Date().toISOString(),
    };

    memoryQueue.push(item);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(memoryQueue));
    notifyListeners();
    return item;
  },

  /**
   * Sends the queued taps oldest first. Each job keeps its own order, but one job's stuck item no longer
   * holds up the others: it is skipped for this round, with everything after it for the same job. With no
   * signal at all, everything waits for the next round. An item that keeps failing for another reason is
   * dropped after MAX_ATTEMPTS rounds once it is an hour old, and the operator is told, so it cannot sit
   * in the queue forever.
   */
  async processQueue(api: OperatorApi): Promise<void> {
    await outbox.init();
    if (ownQueue().length === 0) return;
    // A round already going also picks up what was just queued: wait for it rather than answer too early.
    processing ??= outbox.sendRound(api).finally(() => {
      processing = null;
    });
    return processing;
  },

  /** One round of processQueue. Never call it directly: two at once would send things twice. */
  async sendRound(api: OperatorApi): Promise<void> {
    const sender = owner;

    // Jobs (or the time clock) with an item that failed this round: their later items wait too.
    const held = new Set<string>();

    const save = async () => {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(memoryQueue));
      notifyListeners();
    };
    const reject = async (item: OutboxItem, error: ApiError) => {
      // A refused draft takes its submit with it: sent alone, it would turn in the older ticket on the server.
      const isItsSubmit = (queued: OutboxItem) =>
        item.action === 'save_ticket' && queued.action === 'submit_ticket' && queued.jobId === item.jobId && isOwn(queued);
      memoryQueue = memoryQueue.filter((queued) => queued.id !== item.id && !isItsSubmit(queued));
      rejectedListeners.forEach((fn) => fn(item, error));
      await save();
    };

    try {
      // After hours without signal the login may still be renewing. Sent now, the server would see a stranger
      // and refuse everything for good.
      if (!(await api.hasSession())) return;

      let index = 0;
      // Stops if somebody else signs in halfway.
      while (index < memoryQueue.length && owner === sender) {
        const item = memoryQueue[index];
        const key = queueKeyOf(item);
        if (!isOwn(item) || held.has(key)) {
          index++;
          continue;
        }
        sendingId = item.id;
        try {
          switch (item.action) {
            case 'acknowledge':
              await api.acknowledge(item.jobId, item.payload.at);
              break;
            case 'record_step':
              await api.recordStep(item.jobId, item.payload.step, item.payload.at);
              break;
            case 'undo_step':
              await api.undoStep(item.jobId, item.payload.step);
              break;
            case 'edit_step_time':
              await api.editStepTime(item.jobId, item.payload.step, item.payload.at);
              break;
            case 'save_ticket':
              await api.saveTicket(item.payload.draft as WorkTicketDraft);
              break;
            case 'submit_ticket':
              await api.submitTicket(item.jobId);
              break;
            case 'clock_in':
              await api.clockIn(item.payload.at);
              break;
            case 'clock_out':
              await api.clockOut(item.payload.at);
              break;
          }
          // Sent: take it out of the queue. The next item now sits at the same index.
          memoryQueue = memoryQueue.filter((queued) => queued.id !== item.id);
          await save();
        } catch (error) {
          const apiError = error instanceof ApiError ? error : new ApiError('unknown', 'Something went wrong. Try again.');
          // Refused because the login ran out meanwhile, not because of the tap: keep it for next time.
          if (apiError.code === 'signed_out' || (apiError.code === 'forbidden' && !(await api.hasSession()))) break;
          if (PERMANENT_ERROR_CODES.has(apiError.code)) {
            // Retrying can never work (cancelled job, locked ticket, ...). Drop it and say so: the screen
            // showed the tap as done, the operator must know it was not.
            await reject(item, apiError);
            continue;
          }
          // No signal: nothing else will get through either. Try again next round.
          if (apiError.code === 'offline') break;

          const attempts = (item.attempts ?? 0) + 1;
          const age = Date.now() - new Date(item.createdAt).getTime();
          if (attempts >= MAX_ATTEMPTS && age >= GIVE_UP_AFTER_MS) {
            await reject(item, apiError);
            continue;
          }
          memoryQueue = memoryQueue.map((queued) => (queued.id === item.id ? { ...queued, attempts } : queued));
          await save();
          held.add(key);
          index++;
        }
      }
    } finally {
      sendingId = null;
    }
  },

  async clear(): Promise<void> {
    memoryQueue = [];
    await AsyncStorage.removeItem(STORAGE_KEY);
    notifyListeners();
  },
};
