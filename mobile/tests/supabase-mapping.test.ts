import {
  mapJob,
  mapClockEntries,
  mapClockEntry,
  mapClockEntryOrNull,
  mapJobs,
  mapOperator,
  mapTicket,
  pngDataUrlToBytes,
  ticketToPayload,
} from '@/api/supabase-mapping';
import { isInWindow, restOfWeekWindow, todayWindow } from '@/api/day-window';

const rawJob = {
  id: 'job-1',
  jobNumber: 'ORD-1525',
  jobName: 'Oak Hill Foundation',
  customerName: 'Accurate Concrete',
  site: { label: '24 Oak Hill Road', street: '24 Oak Hill Road', town: 'Litchfield', lat: 44.1, lng: -69.9 },
  shop: { name: 'Warren Yard', label: 'Warren Yard · 1 Main St', street: '1 Main St', town: null, lat: null, lng: null },
  timezone: 'America/New_York',
  arriveShopBy: '2026-11-19T14:00:00.000Z',
  onSiteBy: '2026-11-19T14:00:00.000Z',
  leaveBy: '2026-11-19T13:35:00.000Z',
  pourStartsAt: '2026-11-19T15:30:00.000Z',
  pump: { unit: '02', label: '28m boom' },
  estimatedYards: '18.50',
  notesForOperator: 'Gate code 1234',
  siteContact: { name: 'Sam Lee', role: 'Super', phone: '+12075550100' },
  isCancelled: false,
  changedSinceSeen: true,
  acknowledgedAt: null,
  steps: { arrived_shop: '2026-11-19T14:00:00.000Z', departed_shop: null, arrived_site: null, departed_site: null },
  ticketStatus: 'draft',
};

describe('mapJob', () => {
  it('reads the on-site time from arriveShopBy on a database before 0043, with no leave time', () => {
    const { onSiteBy: _o, leaveBy: _l, ...before } = rawJob;
    const job = mapJob(before);
    expect(job.onSiteBy).toBe('2026-11-19T14:00:00.000Z');
    expect(job.leaveBy).toBeNull();
  });

  it('maps the backend JSON to an OperatorJob', () => {
    const job = mapJob(rawJob);
    expect(job.jobNumber).toBe('ORD-1525');
    expect(job.estimatedYards).toBe(18.5);
    expect(job.shop.name).toBe('Warren Yard');
    expect(job.shop.town).toBeNull();
    expect(job.pump).toEqual({ unit: '02', label: '28m boom' });
    expect(job.steps.arrived_shop).toBe('2026-11-19T14:00:00.000Z');
    expect(job.steps.departed_site).toBeNull();
    expect(job.changedSinceSeen).toBe(true);
    expect(job.ticketStatus).toBe('draft');
    expect(job.onSiteBy).toBe('2026-11-19T14:00:00.000Z');
    expect(job.leaveBy).toBe('2026-11-19T13:35:00.000Z');
  });

  it('copes with missing optional parts', () => {
    const job = mapJob({ ...rawJob, pump: null, siteContact: null, steps: null, notesForOperator: null });
    expect(job.pump).toBeNull();
    expect(job.siteContact).toBeNull();
    expect(job.steps).toEqual({
      arrived_shop: null,
      departed_shop: null,
      arrived_site: null,
      started_pumping: null,
      finished_pumping: null,
      departed_site: null,
    });
    // A database before 0055 sends no fromPreviousJob: the job starts from the shop.
    expect(job.fromPreviousJob).toBe(false);
    // A database before 0053 sends no askForSignature: ask, as the app always did.
    expect(job.askForSignature).toBe(true);
    expect(mapJob({ ...rawJob, askForSignature: false }).askForSignature).toBe(false);
  });

  it('maps the special instruction fields and defaults them on an older database', () => {
    const old = mapJob(rawJob);
    expect(old.powerLines).toBe(false);
    expect(old.unfoldSide).toBeNull();
    expect(old.equipment).toEqual([]);

    const job = mapJob({
      ...rawJob,
      powerLines: true,
      unfoldSide: 'Driver side',
      equipment: [
        { name: '4" Hose', quantity: 150, unit: 'ft' },
        { name: 'Hose Saucers', quantity: '3' },
        { name: '', quantity: 2, unit: 'ft' },
        'junk',
      ],
    });
    expect(job.powerLines).toBe(true);
    expect(job.unfoldSide).toBe('Driver side');
    expect(job.equipment).toEqual([
      { name: '4" Hose', quantity: 150, unit: 'ft' },
      { name: 'Hose Saucers', quantity: 3, unit: 'count' },
    ]);
  });

  it('treats an unknown ticket status as not started', () => {
    expect(mapJob({ ...rawJob, ticketStatus: 'weird' }).ticketStatus).toBe('not_started');
  });

  it('turns a null list into an empty list and rejects non-lists', () => {
    expect(mapJobs(null)).toEqual([]);
    expect(() => mapJobs({})).toThrow();
  });
});

describe('mapOperator', () => {
  it('maps the operator and company', () => {
    const op = mapOperator({
      employeeId: 'e1',
      firstName: 'Rob',
      lastName: 'Black',
      phone: '+12075550168',
      company: { id: 'c1', name: 'Midcoast', town: 'Warren, ME', dispatchPhone: '', termsUrl: null },
    });
    expect(op.firstName).toBe('Rob');
    expect(op.timezone).toBe('America/New_York');
    expect(op.company.termsUrl).toBeNull();

    const centralOp = mapOperator({
      employeeId: 'e2',
      firstName: 'Dave',
      lastName: 'Smith',
      phone: '+12075550169',
      timezone: 'America/Chicago',
      company: { id: 'c1', name: 'Midcoast', town: 'Austin, TX', dispatchPhone: '', termsUrl: null },
    });
    expect(centralOp.timezone).toBe('America/Chicago');
  });
});

describe('tickets', () => {
  it('maps a ticket and hands back the signature path', () => {
    const result = mapTicket({
      jobId: 'job-1',
      arrivedOnSiteAt: null,
      startedPourAt: '2026-11-19T16:00:00.000Z',
      finishedPourAt: null,
      departedSiteAt: null,
      yardsPumped: '12.5',
      hose3inFt: null,
      hose4inFt: 50,
      extras: ['primer_bag'],
      comments: 'ok',
      paymentMethod: 'check',
      paymentAmount: '250.50',
      checkNumber: '1042',
      checkPhotoPath: 'c1/job-1.jpg',
      signerName: 'Sam',
      signaturePng: null,
      signaturePath: 'c1/job-1.png',
      signedAt: null,
      updatedAt: '2026-11-19T17:00:00.000Z',
    });
    expect(result?.signaturePath).toBe('c1/job-1.png');
    expect(result?.checkPhotoPath).toBe('c1/job-1.jpg');
    expect(result?.draft.yardsPumped).toBe(12.5);
    expect(result?.draft.extras).toEqual(['primer_bag']);
    expect(result?.draft.paymentMethod).toBe('check');
    expect(result?.draft.paymentAmount).toBe(250.5);
    expect(result?.draft.checkNumber).toBe('1042');
    expect(result?.draft.checkPhotoPath).toBe('c1/job-1.jpg');
    expect(result?.draft.checkPhotoUri).toBeNull();
    expect(result?.draft.signaturePng).toBeNull();
  });

  it('returns null when there is no ticket', () => {
    expect(mapTicket(null)).toBeNull();
  });

  it('builds the save payload without the image', () => {
    const payload = ticketToPayload(
      {
        jobId: 'job-1', arrivedOnSiteAt: null, startedPourAt: null, finishedPourAt: null, departedSiteAt: null,
        yardsPumped: 5, hose3inFt: null, hose4inFt: null, extras: [], comments: '',
        paymentMethod: 'check', paymentAmount: 250, checkNumber: '1042',
        checkPhotoUri: 'data:image/jpeg;base64,BBBB', checkPhotoPath: null,
        signerName: 'Sam', signaturePng: 'data:image/png;base64,AAAA', signaturePath: null, signedAt: null, updatedAt: '',
      },
      'c1/job-1.png',
      'c1/job-1.jpg'
    );
    expect(payload.signaturePath).toBe('c1/job-1.png');
    expect(payload.checkPhotoPath).toBe('c1/job-1.jpg');
    expect(payload.paymentMethod).toBe('check');
    expect(payload.paymentAmount).toBe(250);
    expect(payload.checkNumber).toBe('1042');
    expect(payload).not.toHaveProperty('signaturePng');
    expect(payload).not.toHaveProperty('checkPhotoUri');
  });

  it('clears check fields in save payload when payment method is cash', () => {
    const payload = ticketToPayload(
      {
        jobId: 'job-1', arrivedOnSiteAt: null, startedPourAt: null, finishedPourAt: null, departedSiteAt: null,
        yardsPumped: 5, hose3inFt: null, hose4inFt: null, extras: [], comments: '',
        paymentMethod: 'cash', paymentAmount: 100, checkNumber: '1042',
        checkPhotoUri: 'data:image/jpeg;base64,BBBB', checkPhotoPath: 'c1/job-1.jpg',
        signerName: null, signaturePng: null, signaturePath: null, signedAt: null, updatedAt: '',
      },
      null,
      'c1/job-1.jpg'
    );
    expect(payload.paymentMethod).toBe('cash');
    expect(payload.paymentAmount).toBe(100);
    expect(payload.checkNumber).toBeNull();
    expect(payload.checkPhotoPath).toBeNull();
  });

  it('decodes a PNG data URL to bytes', () => {
    expect(Array.from(pngDataUrlToBytes('data:image/png;base64,AQID'))).toEqual([1, 2, 3]);
  });
});

describe('day windows (America/New_York)', () => {
  it('today starts at local midnight, in winter (UTC-5)', () => {
    const w = todayWindow(new Date('2026-11-19T17:08:00.000Z'));
    expect(w).toEqual({ from: '2026-11-19T05:00:00.000Z', to: '2026-11-20T05:00:00.000Z' });
  });

  it('uses the zone day, not the UTC day', () => {
    // 02:00 UTC on the 20th is still the evening of the 19th in Maine
    const w = todayWindow(new Date('2026-11-20T02:00:00.000Z'));
    expect(w.from).toBe('2026-11-19T05:00:00.000Z');
  });

  it('handles daylight saving (UTC-4)', () => {
    const w = todayWindow(new Date('2026-07-01T12:00:00.000Z'));
    expect(w).toEqual({ from: '2026-07-01T04:00:00.000Z', to: '2026-07-02T04:00:00.000Z' });
  });

  it('upcoming runs from tomorrow to the end of Saturday', () => {
    // Thursday Nov 19 -> Friday 20 and Saturday 21
    const w = restOfWeekWindow(new Date('2026-11-19T17:08:00.000Z'));
    expect(w).toEqual({ from: '2026-11-20T05:00:00.000Z', to: '2026-11-22T05:00:00.000Z' });
  });

  it('on Sunday, upcoming is Monday through Saturday', () => {
    const w = restOfWeekWindow(new Date('2026-11-22T15:00:00.000Z'));
    expect(w).toEqual({ from: '2026-11-23T05:00:00.000Z', to: '2026-11-29T05:00:00.000Z' });
  });

  it('on Saturday, nothing is left this week', () => {
    const w = restOfWeekWindow(new Date('2026-11-21T15:00:00.000Z'));
    expect(w.from >= w.to).toBe(true);
  });

  it('uses the zone day: Saturday night in Maine is already Sunday in UTC', () => {
    // 03:00 UTC Sunday Nov 22 = 10 PM Saturday in Maine
    const w = restOfWeekWindow(new Date('2026-11-22T03:00:00.000Z'));
    expect(w.from >= w.to).toBe(true);
  });

  it('isInWindow includes the start and excludes the end', () => {
    const w = { from: '2026-11-20T05:00:00.000Z', to: '2026-11-22T05:00:00.000Z' };
    expect(isInWindow('2026-11-20T05:00:00.000Z', w)).toBe(true);
    expect(isInWindow('2026-11-22T05:00:00.000Z', w)).toBe(false);
  });
});

describe('time entries', () => {
  const raw = { id: 'te-1', clock_in: '2026-11-17T11:00:00+00:00', clock_out: null, break_minutes: 15, job_id: null };

  it('maps an open entry', () => {
    expect(mapClockEntry(raw)).toEqual({
      id: 'te-1',
      clockedInAt: '2026-11-17T11:00:00.000Z',
      clockedOutAt: null,
      breakMinutes: 15,
      jobId: null,
    });
  });

  it('maps a closed entry with a job', () => {
    const e = mapClockEntry({ ...raw, clock_out: '2026-11-17T15:00:00+00:00', job_id: 'job-9' });
    expect(e.clockedOutAt).toBe('2026-11-17T15:00:00.000Z');
    expect(e.jobId).toBe('job-9');
  });

  it('maps null (never clocked in) and lists', () => {
    expect(mapClockEntryOrNull(null)).toBeNull();
    expect(mapClockEntries(null)).toEqual([]);
    expect(mapClockEntries([raw, raw]).length).toBe(2);
  });

  it('rejects an entry without a start', () => {
    expect(() => mapClockEntry({ id: 'x' })).toThrow();
    expect(() => mapClockEntries({})).toThrow();
  });
});
