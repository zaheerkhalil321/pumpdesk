import { SupabaseClient } from '@supabase/supabase-js';
import { getSupabase } from '@/lib/supabase';
import { OperatorApi } from './operator-api';
import { restOfWeekWindow, todayWindow } from './day-window';
import { DEFAULT_TIMEZONE } from '@/lib/dates';
import { mapSupabaseError } from './supabase-errors';
import {
  checkPhotoPathFor,
  jpegDataUrlToBytes,
  mapClockEntries,
  mapClockEntry,
  mapClockEntryOrNull,
  mapExtras,
  mapJob,
  mapJobs,
  mapOperator,
  mapTicket,
  pngDataUrlToBytes,
  signaturePathFor,
  ticketToPayload,
} from './supabase-mapping';
import {
  ApiError,
  ClockEntry,
  JobStep,
  Operator,
  OperatorJob,
  TicketExtra,
  WorkTicketDraft,
} from './types';

const SIGNATURE_BUCKET = 'signatures';
const CHECK_PHOTO_BUCKET = 'check-photos';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export class SupabaseApi implements OperatorApi {
  private operatorTimezone: string | null = null;

  /** Images known to be in storage, by path: an unchanged one is not uploaded again on every save. */
  private storedImages = new Map<string, string>();

  // The client is created on first use (tests pass their own factory).
  constructor(private readonly clientFactory: () => SupabaseClient = getSupabase) {}

  private get db(): SupabaseClient {
    return this.clientFactory();
  }

  /** Calls an RPC and returns its JSON, or throws an ApiError. */
  private async rpc(fn: string, args?: Record<string, unknown>): Promise<unknown> {
    const { data, error } = await this.db.rpc(fn, args);
    if (error) throw mapSupabaseError(error);
    return data;
  }

  async sendCode(phoneE164: string): Promise<void> {
    const { error } = await this.db.auth.signInWithOtp({ phone: phoneE164 });
    if (error) throw mapSupabaseError(error);
  }

  async verifyCode(phoneE164: string, code: string): Promise<void> {
    const { error } = await this.db.auth.verifyOtp({ phone: phoneE164, token: code, type: 'sms' });
    if (error) throw mapSupabaseError(error);
    try {
      await this.rpc('link_operator_login');
    } catch (e) {
      // A login that is not an operator must not stay signed in.
      await this.db.auth.signOut({ scope: 'local' }).catch(() => undefined);
      throw e;
    }
  }

  async signOut(): Promise<void> {
    this.operatorTimezone = null;
    this.storedImages.clear();
    // "local" removes the login from this phone first, so signing out works with no signal too. An error
    // only means the server was not told; the login is gone from here either way.
    await this.db.auth.signOut({ scope: 'local' });
  }

  async hasSession(): Promise<boolean> {
    const { data, error } = await this.db.auth.getSession();
    return !error && !!data.session;
  }

  async getMe(): Promise<Operator> {
    const { data, error } = await this.db.auth.getSession();
    // No signal while the saved login is being refreshed: "offline", not "signed out".
    if (error) throw mapSupabaseError(error);
    if (!data.session) throw new ApiError('forbidden', 'Not signed in.');
    const op = mapOperator(await this.rpc('operator_me'));
    this.operatorTimezone = op.timezone;
    return op;
  }

  onSignedOut(listener: () => void): () => void {
    const { data } = this.db.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        this.operatorTimezone = null;
        listener();
      }
    });
    return () => data.subscription.unsubscribe();
  }

  private timezoneLookup: Promise<string> | null = null;

  /**
   * The operator's branch timezone, which decides where "today" starts. Right after the app opens the
   * job lists can load before operator_me has answered: ask for it first instead of guessing Eastern.
   */
  private async listTimezone(): Promise<string> {
    if (this.operatorTimezone) return this.operatorTimezone;
    this.timezoneLookup ??= this.getMe()
      .then((op) => op.timezone)
      .catch(() => DEFAULT_TIMEZONE)
      .finally(() => {
        this.timezoneLookup = null;
      });
    return this.timezoneLookup;
  }

  async listToday(): Promise<OperatorJob[]> {
    const w = todayWindow(new Date(), await this.listTimezone());
    return mapJobs(await this.rpc('operator_jobs', { p_from: w.from, p_to: w.to }));
  }

  async listUpcoming(): Promise<OperatorJob[]> {
    const w = restOfWeekWindow(new Date(), await this.listTimezone());
    if (w.from >= w.to) return []; // Saturday: nothing left this week
    return mapJobs(await this.rpc('operator_jobs', { p_from: w.from, p_to: w.to }));
  }

  async getJob(jobId: string): Promise<OperatorJob> {
    return mapJob(await this.rpc('operator_job', { p_job_id: jobId }));
  }

  async markSeen(jobId: string): Promise<void> {
    await this.rpc('mark_job_seen', { p_job_id: jobId });
  }

  async acknowledge(jobId: string, at: string): Promise<void> {
    await this.rpc('acknowledge_assignment', { p_job_id: jobId, p_at: at });
  }

  async recordStep(jobId: string, step: JobStep, at: string): Promise<void> {
    await this.rpc('record_job_step', { p_job_id: jobId, p_step: step, p_at: at });
  }

  async undoStep(jobId: string, step: JobStep): Promise<void> {
    await this.rpc('undo_job_step', { p_job_id: jobId, p_step: step });
  }

  async editStepTime(jobId: string, step: JobStep, at: string): Promise<void> {
    await this.rpc('edit_job_step_time', { p_job_id: jobId, p_step: step, p_at: at });
  }

  async listTimeEntries(from: string, to: string): Promise<ClockEntry[]> {
    return mapClockEntries(await this.rpc('operator_time_entries', { p_from: from, p_to: to }));
  }

  async clockIn(at: string): Promise<ClockEntry> {
    return mapClockEntry(await this.rpc('clock_in', { p_at: at }));
  }

  async clockOut(at: string): Promise<ClockEntry | null> {
    return mapClockEntryOrNull(await this.rpc('clock_out', { p_at: at }));
  }

  async getTicketExtras(): Promise<TicketExtra[]> {
    return mapExtras(await this.rpc('ticket_extras'));
  }

  async getTicket(jobId: string): Promise<WorkTicketDraft | null> {
    const ticket = mapTicket(await this.rpc('get_work_ticket', { p_job_id: jobId }));
    if (!ticket) return null;
    if (ticket.signaturePath) {
      const { data, error } = await this.db.storage.from(SIGNATURE_BUCKET).download(ticket.signaturePath);
      if (!error && data) {
        ticket.draft.signaturePng = await blobToDataUrl(data);
        this.storedImages.set(ticket.signaturePath, ticket.draft.signaturePng);
      }
    }
    if (ticket.checkPhotoPath) {
      const { data, error } = await this.db.storage.from(CHECK_PHOTO_BUCKET).download(ticket.checkPhotoPath);
      if (!error && data) {
        ticket.draft.checkPhotoUri = await blobToDataUrl(data);
        this.storedImages.set(ticket.checkPhotoPath, ticket.draft.checkPhotoUri);
      }
    }
    return ticket.draft;
  }

  /**
   * Why a ticket's signature or check photo upload failed. Storage refuses the same way when the ticket
   * was already turned in and when the job is not the operator's, so a refusal asks for the job: a sent
   * ticket reads "already turned in", anything else stays "no access".
   */
  private async uploadError(jobId: string, error: unknown): Promise<ApiError> {
    const mapped = mapSupabaseError(error);
    if (mapped.code !== 'forbidden') return mapped;
    try {
      const job = await this.getJob(jobId);
      if (job.ticketStatus === 'submitted') return mapSupabaseError({ message: 'ticket_locked' });
    } catch {
      // The job cannot be read either: no access is the right answer.
    }
    return mapped;
  }

  /** Uploads a ticket's image unless that same image is already saved. */
  private async uploadImage(
    bucket: string,
    path: string,
    jobId: string,
    dataUrl: string,
    toBytes: (dataUrl: string) => Uint8Array,
    contentType: string,
  ): Promise<void> {
    if (this.storedImages.get(path) === dataUrl) return;
    const { error } = await this.db.storage.from(bucket).upload(path, toBytes(dataUrl), { contentType, upsert: true });
    if (error) throw await this.uploadError(jobId, error);
    this.storedImages.set(path, dataUrl);
  }

  async saveTicket(draft: WorkTicketDraft): Promise<void> {
    const signature = draft.signaturePng;
    const checkPhoto = draft.paymentMethod === 'check' ? draft.checkPhotoUri : null;
    const companyId = signature || checkPhoto ? (await this.getMe()).company.id : null;

    // With no picture here (its download failed), the one already saved stays on the ticket.
    let signaturePath = draft.signaturePath ?? null;
    if (companyId && signature) {
      signaturePath = signaturePathFor(companyId, draft.jobId);
      await this.uploadImage(SIGNATURE_BUCKET, signaturePath, draft.jobId, signature, pngDataUrlToBytes, 'image/png');
    }

    let checkPhotoPath = draft.paymentMethod === 'check' ? (draft.checkPhotoPath ?? null) : null;
    if (companyId && checkPhoto) {
      checkPhotoPath = checkPhotoPathFor(companyId, draft.jobId);
      await this.uploadImage(CHECK_PHOTO_BUCKET, checkPhotoPath, draft.jobId, checkPhoto, jpegDataUrlToBytes, 'image/jpeg');
    }

    await this.rpc('save_work_ticket', {
      p_draft: ticketToPayload(draft, signaturePath, checkPhotoPath),
    });
  }

  async submitTicket(jobId: string): Promise<void> {
    await this.rpc('submit_work_ticket', { p_job_id: jobId });
  }
}

export const supabaseApi = new SupabaseApi();
