'use client';

import { useSyncExternalStore } from 'react';

/** The sounds dispatch hears when a crew does something. On unless turned off; the choice is per device. */

const CHOICE_KEY = 'pumpdesk_alert_sound';
const LAST_RUNG_KEY = 'pumpdesk_alert_sound_last';
const VOLUME = 0.5;

/** "bell" for each step of a job, "done" for the ones that finish it. */
export type AlertSound = 'bell' | 'done';

/** One tone: its pitch (Hz), loudness, how long it rings and how long after the start it begins (seconds). */
type Tone = { pitch: number; loudness: number; rings: number; after?: number };

/** Four notes going up, each with a soft octave above it: unmistakably not the bell. */
const DONE_NOTES = [392, 494, 587, 784];

const SOUNDS: Record<AlertSound, readonly Tone[]> = {
  // A deep bell. The low tones ring longest.
  bell: [
    { pitch: 196, loudness: 0.34, rings: 2.6 },
    { pitch: 392, loudness: 0.3, rings: 2.0 },
    { pitch: 466, loudness: 0.12, rings: 1.4 },
    { pitch: 587, loudness: 0.1, rings: 1.0 },
    { pitch: 784, loudness: 0.1, rings: 0.8 },
    { pitch: 1176, loudness: 0.04, rings: 0.4 },
  ],
  done: DONE_NOTES.flatMap((pitch, index) => {
    const after = index * 0.16;
    const rings = index === DONE_NOTES.length - 1 ? 1.8 : 0.7;
    return [
      { pitch, loudness: 0.34, rings, after },
      { pitch: pitch * 2, loudness: 0.08, rings: rings / 2, after },
    ];
  }),
};

const listeners = new Set<() => void>();
let audio: AudioContext | null = null;

export function isAlertSoundOn(): boolean {
  try {
    return localStorage.getItem(CHOICE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setAlertSoundOn(on: boolean) {
  try {
    localStorage.setItem(CHOICE_KEY, on ? 'on' : 'off');
  } catch {
    // Storage is blocked: the bell stays on.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab changed it.
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** Whether the bell is on for this device. */
export function useAlertSoundOn(): boolean {
  return useSyncExternalStore(subscribe, isAlertSoundOn, () => true);
}

/**
 * Browsers allow sound only after the person has clicked or typed on the page once. Readies the bell on
 * the first click or key, so it can ring later on its own. Returns the clean-up.
 */
export function readyAlertSound(): () => void {
  const ready = () => {
    audio ??= new AudioContext();
    void audio.resume().catch(() => undefined);
    stop();
  };
  const stop = () => {
    window.removeEventListener('pointerdown', ready);
    window.removeEventListener('keydown', ready);
  };
  window.addEventListener('pointerdown', ready);
  window.addEventListener('keydown', ready);
  return stop;
}

/** Plays a sound once, whatever the switch says. Silent when the browser does not allow sound yet. */
export async function playAlertSound(sound: AlertSound): Promise<boolean> {
  try {
    audio ??= new AudioContext();
    // While sound is not allowed yet, resume() waits for a click; a sound that late would only confuse.
    void audio.resume().catch(() => undefined);
    if (audio.state !== 'running') await new Promise((done) => setTimeout(done, 100));
    if (audio.state !== 'running') return false;

    const now = audio.currentTime + 0.01;
    for (const { pitch, loudness, rings, after = 0 } of SOUNDS[sound]) {
      const start = now + after;
      const tone = audio.createOscillator();
      const level = audio.createGain();
      tone.frequency.value = pitch;
      level.gain.setValueAtTime(0.0001, start);
      level.gain.exponentialRampToValueAtTime(loudness * VOLUME, start + 0.008);
      level.gain.exponentialRampToValueAtTime(0.0001, start + rings);
      tone.connect(level).connect(audio.destination);
      tone.start(start);
      tone.stop(start + rings);
    }
    return true;
  } catch {
    return false;
  }
}

/** True for the first tab that asks about this news, so two open dashboards ring once, not twice. */
async function isFirstToRing(newsId: string): Promise<boolean> {
  const claim = () => {
    try {
      if (localStorage.getItem(LAST_RUNG_KEY) === newsId) return false;
      localStorage.setItem(LAST_RUNG_KEY, newsId);
    } catch {
      // Storage is blocked: ring anyway.
    }
    return true;
  };
  return navigator.locks ? navigator.locks.request('pumpdesk-alert-sound', claim) : claim();
}

/** The sound for crew news: once per news, in one tab, and only when the switch is on. */
export async function alertForNews(newsId: string, sound: AlertSound): Promise<void> {
  if (isAlertSoundOn() && (await isFirstToRing(newsId))) await playAlertSound(sound);
}
