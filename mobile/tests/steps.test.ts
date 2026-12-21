import {
  awaitsAcknowledgement,
  getJobProgressState,
  getJobBadgeInfo,
  getNextStep,
  isOnSiteState,
  stepsFor,
  validateStepTimeEdit,
} from '../src/features/steps';
import { OperatorJob } from '../src/api/types';

function createTestJob(overrides: Partial<OperatorJob> = {}): OperatorJob {
  return {
    id: 'test-1',
    jobNumber: 'ORD-001',
    jobName: 'Test Foundation',
    customerName: 'Test Concrete',
    site: {
      label: '123 Site St',
      street: '123 Site St',
      town: 'Town',
      lat: null,
      lng: null,
    },
    shop: {
      name: 'Test Shop',
      label: 'Shop Address',
      street: 'Shop St',
      town: 'Shop Town',
      lat: null,
      lng: null,
    },
    timezone: 'America/New_York',
    onSiteBy: '2026-09-25T08:00:00.000Z',
    leaveBy: null,
    pourStartsAt: '2026-09-25T10:30:00.000Z',
    pump: { unit: '02', label: '28m boom' },
    estimatedYards: 40,
    notesForOperator: null,
    powerLines: false,
    unfoldSide: null,
    equipment: [],
    siteContact: null,
    isCancelled: false,
    changedSinceSeen: false,
    acknowledgedAt: null,
    steps: {
      arrived_shop: null,
      departed_shop: null,
      arrived_site: null,
      started_pumping: null,
      finished_pumping: null,
      departed_site: null,
    },
    ticketStatus: 'not_started',
    fromPreviousJob: false,
    askForSignature: true,
    ...overrides,
  };
}

describe('Steps and Progress Logic', () => {
  it('determines progress states accurately', () => {
    const job = createTestJob();
    expect(getJobProgressState(job)).toBe('not_acknowledged');

    job.acknowledgedAt = '2026-09-25T07:30:00.000Z';
    expect(getJobProgressState(job)).toBe('acknowledged');

    job.steps.arrived_shop = '2026-09-25T08:02:00.000Z';
    expect(getJobProgressState(job)).toBe('arrived_shop');

    job.steps.departed_shop = '2026-09-25T08:41:00.000Z';
    expect(getJobProgressState(job)).toBe('departed_shop');

    job.steps.arrived_site = '2026-09-25T09:15:00.000Z';
    expect(getJobProgressState(job)).toBe('arrived_site');

    job.steps.started_pumping = '2026-09-25T10:30:00.000Z';
    expect(getJobProgressState(job)).toBe('started_pumping');

    job.steps.finished_pumping = '2026-09-25T11:30:00.000Z';
    expect(getJobProgressState(job)).toBe('finished_pumping');

    job.steps.departed_site = '2026-09-25T11:45:00.000Z';
    expect(getJobProgressState(job)).toBe('departed_site');
  });

  it('determines badge info according to progress state', () => {
    const job = createTestJob();
    expect(getJobBadgeInfo(job)).toEqual({ label: 'New', tone: 'neutral' });

    job.acknowledgedAt = '2026-09-25T07:30:00.000Z';
    expect(getJobBadgeInfo(job)).toEqual({ label: 'Acknowledged', tone: 'primary' });

    job.steps.arrived_shop = '2026-09-25T08:02:00.000Z';
    expect(getJobBadgeInfo(job)).toEqual({ label: 'Acknowledged', tone: 'primary' });

    job.steps.departed_shop = '2026-09-25T08:41:00.000Z';
    expect(getJobBadgeInfo(job)).toEqual({ label: 'On the way to job site', tone: 'primary' });

    job.steps.arrived_site = '2026-09-25T09:15:00.000Z';
    expect(getJobBadgeInfo(job)).toBeNull();

    job.isCancelled = true;
    expect(getJobBadgeInfo(job)).toEqual({ label: 'Cancelled', tone: 'danger' });
  });

  it('determines the next step correctly', () => {
    const job = createTestJob();
    // Before acknowledgment, next step is null (must acknowledge first)
    expect(getNextStep(job)).toBeNull();

    job.acknowledgedAt = '2026-09-25T07:30:00.000Z';
    expect(getNextStep(job)).toBe('arrived_shop');

    job.steps.arrived_shop = '2026-09-25T08:02:00.000Z';
    expect(getNextStep(job)).toBe('departed_shop');

    job.steps.departed_shop = '2026-09-25T08:41:00.000Z';
    expect(getNextStep(job)).toBe('arrived_site');

    job.steps.arrived_site = '2026-09-25T09:15:00.000Z';
    expect(getNextStep(job)).toBe('started_pumping');

    job.steps.started_pumping = '2026-09-25T10:30:00.000Z';
    expect(getNextStep(job)).toBe('finished_pumping');

    job.steps.finished_pumping = '2026-09-25T11:30:00.000Z';
    expect(getNextStep(job)).toBe('departed_site');

    job.steps.departed_site = '2026-09-25T11:45:00.000Z';
    expect(getNextStep(job)).toBeNull();
  });

  it('goes straight to Depart job site when pumping was skipped', () => {
    const job = createTestJob({ acknowledgedAt: '2026-09-25T07:30:00.000Z' });
    job.steps.arrived_site = '2026-09-25T09:15:00.000Z';
    job.steps.departed_site = '2026-09-25T11:45:00.000Z';
    expect(getNextStep(job)).toBeNull();
  });

  it('skips the shop for a job that comes straight from the one before', () => {
    const job = createTestJob({ acknowledgedAt: '2026-09-25T07:30:00.000Z', fromPreviousJob: true });
    expect(stepsFor(job)).toEqual(['arrived_site', 'started_pumping', 'finished_pumping', 'departed_site']);
    expect(getNextStep(job)).toBe('arrived_site');
    expect(stepsFor(createTestJob())).toHaveLength(6);
  });

  it('shows Pumping and Cleaning up badges on site', () => {
    const job = createTestJob({ acknowledgedAt: '2026-09-25T07:30:00.000Z' });
    job.steps.arrived_site = '2026-09-25T09:15:00.000Z';
    job.steps.started_pumping = '2026-09-25T10:30:00.000Z';
    expect(getJobBadgeInfo(job)).toEqual({ label: 'Pumping', tone: 'primary' });
    expect(isOnSiteState(getJobProgressState(job))).toBe(true);
    job.steps.finished_pumping = '2026-09-25T11:30:00.000Z';
    expect(getJobBadgeInfo(job)).toEqual({ label: 'Cleaning up', tone: 'primary' });
  });

  it('validates step time editing boundaries', () => {
    const job = createTestJob({
      acknowledgedAt: '2026-01-01T07:00:00.000Z',
      steps: {
        arrived_shop: '2026-01-01T08:00:00.000Z',
        departed_shop: '2026-01-01T08:40:00.000Z',
        arrived_site: '2026-01-01T09:15:00.000Z',
        started_pumping: null,
        finished_pumping: null,
        departed_site: null,
      },
    });

    // Editing departed_shop: must be after arrived_shop (08:00) and before arrived_site (09:15)
    expect(validateStepTimeEdit(job, 'departed_shop', '2026-01-01T08:20:00.000Z')).toEqual({
      valid: true,
    });

    // Too early (before arrived_shop)
    const tooEarly = validateStepTimeEdit(job, 'departed_shop', '2026-01-01T07:50:00.000Z');
    expect(tooEarly.valid).toBe(false);
    expect(tooEarly.error).toContain('must be after Arrived at shop');

    // Too late (after arrived_site)
    const tooLate = validateStepTimeEdit(job, 'departed_shop', '2026-01-01T09:30:00.000Z');
    expect(tooLate.valid).toBe(false);
    expect(tooLate.error).toContain('must be before Arrived at job site');
  });

  it('checks an edit against the nearest recorded steps, past skipped ones', () => {
    const job = createTestJob({
      acknowledgedAt: '2026-01-01T07:00:00.000Z',
      steps: {
        arrived_shop: null,
        departed_shop: null,
        arrived_site: '2026-01-01T09:15:00.000Z',
        started_pumping: null,
        finished_pumping: '2026-01-01T11:00:00.000Z',
        departed_site: null,
      },
    });
    const late = validateStepTimeEdit(job, 'arrived_site', '2026-01-01T11:30:00.000Z');
    expect(late.valid).toBe(false);
    expect(late.error).toContain('must be before Finished pumping');
  });
});

describe('awaitsAcknowledgement', () => {
  const steps = createTestJob().steps;

  it('is on for a new job only', () => {
    expect(awaitsAcknowledgement(createTestJob())).toBe(true);
    expect(awaitsAcknowledgement(createTestJob({ acknowledgedAt: '2026-09-25T06:00:00.000Z' }))).toBe(false);
  });

  it('is off once the job started, finished or was cancelled, even if it was never acknowledged', () => {
    expect(awaitsAcknowledgement(createTestJob({ steps: { ...steps, arrived_shop: '2026-09-25T06:30:00.000Z' } }))).toBe(false);
    expect(awaitsAcknowledgement(createTestJob({ steps: { ...steps, departed_site: '2026-09-25T14:00:00.000Z' } }))).toBe(false);
    expect(awaitsAcknowledgement(createTestJob({ ticketStatus: 'submitted' }))).toBe(false);
    expect(awaitsAcknowledgement(createTestJob({ isCancelled: true }))).toBe(false);
  });
});
