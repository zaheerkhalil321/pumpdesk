import { OperatorJob, JobStep } from '@/api/types';

/** Every step, in order. The server refuses a step that comes before one already recorded. */
export const STEP_SEQUENCE: JobStep[] = [
  'arrived_shop',
  'departed_shop',
  'arrived_site',
  'started_pumping',
  'finished_pumping',
  'departed_site',
];

/** The steps at the shop, which a job that comes straight from the job before leaves out. */
const SHOP_STEPS: ReadonlySet<JobStep> = new Set(['arrived_shop', 'departed_shop']);

/**
 * The steps this job asks for. A job the crew drives to straight from the pump's job before has no
 * shop stop: leaving that job's site is what puts this one en route.
 */
export function stepsFor(job: OperatorJob): JobStep[] {
  return job.fromPreviousJob ? STEP_SEQUENCE.filter((step) => !SHOP_STEPS.has(step)) : STEP_SEQUENCE;
}

export const STEP_LABELS: Record<JobStep, { action: string; completed: string }> = {
  arrived_shop: {
    action: 'Arrived at shop',
    completed: 'Arrived at shop',
  },
  departed_shop: {
    action: 'Depart shop',
    completed: 'Departed shop',
  },
  arrived_site: {
    action: 'Arrived at job site',
    completed: 'Arrived at job site',
  },
  started_pumping: {
    action: 'Start pumping',
    completed: 'Started pumping',
  },
  finished_pumping: {
    action: 'Finish pumping',
    completed: 'Finished pumping',
  },
  departed_site: {
    action: 'Depart job site',
    completed: 'Departed site',
  },
};

export type JobProgressState =
  | 'not_acknowledged'
  | 'acknowledged'
  | 'arrived_shop'
  | 'departed_shop'
  | 'arrived_site'
  | 'started_pumping'
  | 'finished_pumping'
  | 'departed_site';

export function getJobProgressState(job: OperatorJob): JobProgressState {
  if (job.steps.departed_site) return 'departed_site';
  if (job.steps.finished_pumping) return 'finished_pumping';
  if (job.steps.started_pumping) return 'started_pumping';
  if (job.steps.arrived_site) return 'arrived_site';
  if (job.steps.departed_shop) return 'departed_shop';
  if (job.steps.arrived_shop) return 'arrived_shop';
  if (job.acknowledgedAt) return 'acknowledged';
  return 'not_acknowledged';
}

/**
 * True while the operator still has to acknowledge the job. Once a step is recorded, the ticket is in or the
 * job is cancelled, there is nothing left to acknowledge, even if dispatch never got an answer.
 */
export function awaitsAcknowledgement(job: OperatorJob): boolean {
  return !job.isCancelled && job.ticketStatus !== 'submitted' && getJobProgressState(job) === 'not_acknowledged';
}

/** True while the crew is at the site: arrived, pumping, or cleaning up after pumping. */
export function isOnSiteState(state: JobProgressState): boolean {
  return state === 'arrived_site' || state === 'started_pumping' || state === 'finished_pumping';
}

export interface BadgeInfo {
  label: string;
  tone: 'primary' | 'neutral' | 'warning' | 'danger';
}

export function getJobBadgeInfo(job: OperatorJob): BadgeInfo | null {
  if (job.isCancelled) {
    return { label: 'Cancelled', tone: 'danger' };
  }

  const state = getJobProgressState(job);
  switch (state) {
    case 'not_acknowledged':
      return { label: 'New', tone: 'neutral' };
    case 'acknowledged':
    case 'arrived_shop':
      return { label: 'Acknowledged', tone: 'primary' };
    case 'departed_shop':
      return { label: 'On the way to job site', tone: 'primary' };
    case 'started_pumping':
      return { label: 'Pumping', tone: 'primary' };
    case 'finished_pumping':
      return { label: 'Cleaning up', tone: 'primary' };
    case 'arrived_site':
    case 'departed_site':
      return null;
  }
}

/** The step to tap next: the first one not done yet, after the last one done. */
export function getNextStep(job: OperatorJob): JobStep | null {
  if (!job.acknowledgedAt) return null;
  const steps = stepsFor(job);
  let lastDone = -1;
  steps.forEach((step, index) => {
    if (job.steps[step]) lastDone = index;
  });
  return steps[lastDone + 1] ?? null;
}

/**
 * A new time for a recorded step must sit between the recorded steps around it, as the server
 * checks: after every earlier one and before every later one.
 */
export function validateStepTimeEdit(
  job: OperatorJob,
  stepToEdit: JobStep,
  newTimeIso: string
): { valid: boolean; error?: string } {
  const newDate = new Date(newTimeIso);
  const now = new Date();

  if (newDate > now) {
    return { valid: false, error: 'Step time cannot be in the future.' };
  }

  const stepIndex = STEP_SEQUENCE.indexOf(stepToEdit);

  // The nearest recorded step before it
  for (let i = stepIndex - 1; i >= 0; i--) {
    const prevStep = STEP_SEQUENCE[i];
    const prevTime = job.steps[prevStep];
    if (!prevTime) continue;
    if (newDate < new Date(prevTime)) {
      return {
        valid: false,
        error: `This time must be after ${STEP_LABELS[prevStep].completed}.`,
      };
    }
    break;
  }

  // The nearest recorded step after it
  for (let i = stepIndex + 1; i < STEP_SEQUENCE.length; i++) {
    const nextStep = STEP_SEQUENCE[i];
    const nextTime = job.steps[nextStep];
    if (!nextTime) continue;
    if (newDate > new Date(nextTime)) {
      return {
        valid: false,
        error: `This time must be before ${STEP_LABELS[nextStep].completed}.`,
      };
    }
    break;
  }

  return { valid: true };
}
