/**
 * The schedule board the dispatcher was looking at (day, branch and view), carried in the links that leave
 * the board so "Back to schedule" opens the same one. Its own names, apart from an order's date and branch:
 * a job opened from Saturday's board may start on Friday, or be for another branch.
 */
export interface ScheduleReturn {
  /** yyyy-MM-dd */
  date: string;
  branch?: string;
  view?: string;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const VIEWS = new Set(['day', 'week', 'list']);

/** The query values a link out of the board adds. */
export function scheduleReturnParams(board: ScheduleReturn): Record<string, string> {
  return {
    from: 'schedule',
    boardDate: board.date,
    ...(board.branch ? { boardBranch: board.branch } : {}),
    ...(board.view ? { boardView: board.view } : {}),
  };
}

/** The board a link came from, or null when it did not come from one. */
export function readScheduleReturn(params: { get: (name: string) => string | null }): ScheduleReturn | null {
  const date = params.get('boardDate');
  if (!date || !ISO_DAY.test(date)) return null;
  const branch = params.get('boardBranch');
  const view = params.get('boardView');
  return {
    date,
    ...(branch ? { branch } : {}),
    ...(view && VIEWS.has(view) ? { view } : {}),
  };
}

/** The address of a board. */
export function scheduleHref(board: ScheduleReturn): string {
  const query = new URLSearchParams({ date: board.date });
  if (board.view) query.set('view', board.view);
  if (board.branch) query.set('branch', board.branch);
  return `/schedule?${query.toString()}`;
}
