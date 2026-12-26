/** A clock many parts of the screen can listen to, on one timer that runs only while someone listens. */
export interface SharedClock {
  subscribe: (listener: () => void) => () => void;
  /** The start of the current step (ms): the same value until the next tick. */
  getNow: () => number;
}

/** Ticks right as each new step (second, minute) of the real time starts, so every display turns over together. */
export function createSharedClock(stepMs: number): SharedClock {
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const schedule = () => {
    // Timed afresh from the real clock on every tick, so it never drifts.
    timer = setTimeout(() => {
      schedule();
      listeners.forEach((listener) => listener());
    }, stepMs - (Date.now() % stepMs) + 5);
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      if (timer === null) schedule();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
      };
    },
    getNow: () => Math.floor(Date.now() / stepMs) * stepMs,
  };
}
