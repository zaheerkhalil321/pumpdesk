'use client';

import { useEffect, useState } from 'react';

import { getDriveTime } from '@/features/orders/server/actions';

const DEBOUNCE_MS = 600;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type DriveTimeStatus =
  | { state: 'idle' }
  | { state: 'loading' }
  /** Google gave no answer, so there is no number to show. */
  | { state: 'failed' }
  | { state: 'ready'; from: 'shop' | 'yard' | 'job'; yardName: string | null; minutes: number };

interface UseDriveTimeOptions {
  enabled: boolean;
  date: string;
  pumpId: string | null;
  /** Hours from midnight where the job's block starts. */
  startHour: number;
  destination: string;
  ignoreId?: string;
  /** Linked to the previous job: drive from it. Otherwise from the operator's yard, or the shop. */
  linked: boolean;
  /** The operator on the order, whose home yard is where an unlinked drive starts. */
  operatorId?: string;
}

/**
 * Asks Google how long the drive into this job takes, from the pump's previous job or the yard, once the
 * pump, time and address are known. An answer only counts for the trip it was asked about: as soon as
 * anything changes the status is loading again, so a number on screen is never for another trip.
 */
export function useDriveTime({ enabled, date, pumpId, startHour, destination, ignoreId, linked, operatorId }: UseDriveTimeOptions): DriveTimeStatus {
  const [answer, setAnswer] = useState<{ trip: string; status: DriveTimeStatus } | null>(null);

  const address = destination.trim();
  const ready = enabled && Boolean(pumpId && UUID.test(pumpId)) && address.length >= 5 && Boolean(date);
  const trip = [date, pumpId, startHour, address, ignoreId, linked, operatorId].join('|');

  useEffect(() => {
    if (!ready || !pumpId) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await getDriveTime({
        date,
        pumpId,
        // Prep for a pour just after midnight starts the evening before.
        startHour: Math.max(0, startHour),
        destination: address,
        linked,
        ...(operatorId ? { operatorId } : {}),
        ...(ignoreId ? { ignoreId } : {}),
      }).catch(() => null);
      if (cancelled) return;
      setAnswer({
        trip,
        status:
          result?.ok && result.data.minutes !== null
            ? { state: 'ready', from: result.data.from, yardName: result.data.yardName, minutes: result.data.minutes }
            : { state: 'failed' },
      });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ready, trip, date, pumpId, startHour, address, ignoreId, linked, operatorId]);

  if (!ready) return { state: 'idle' };
  return answer?.trip === trip ? answer.status : { state: 'loading' };
}
