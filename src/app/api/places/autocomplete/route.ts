import { NextResponse, type NextRequest } from 'next/server';

import { getSession } from '@/server/session';
import { errorFields, log } from '@/server/log';
import { mayAskGoogle } from '@/server/rate-limit';
import { createClient } from '@/server/supabase';

const AUTOCOMPLETE_URL = 'https://places.googleapis.com/v1/places:autocomplete';
const MIN_LENGTH = 3;
const MAX_LENGTH = 120;
/** "?kind=street" asks for street addresses only, for a form's street box (no towns or counties). */
const STREET_TYPES = ['street_address', 'premise', 'subpremise', 'route'];

type AutocompleteResponse = {
  suggestions?: { placePrediction?: { placeId?: string; text?: { text?: string } } }[];
};

/**
 * Address suggestions from Google Places. The key stays on the server and only signed-in
 * users can call this. An empty list is always a safe answer: the field still takes typed text.
 */
export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ suggestions: [] }, { status: 401 });

  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  const input = (request.nextUrl.searchParams.get('q') ?? '').trim().slice(0, MAX_LENGTH);
  const sessionToken = request.nextUrl.searchParams.get('token')?.slice(0, 64);
  const streetsOnly = request.nextUrl.searchParams.get('kind') === 'street';
  if (!apiKey || input.length < MIN_LENGTH) return NextResponse.json({ suggestions: [] });

  try {
    if (!(await mayAskGoogle(await createClient()))) return NextResponse.json({ suggestions: [] });
    const response = await fetch(AUTOCOMPLETE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey },
      body: JSON.stringify({
        input,
        includedRegionCodes: ['us'],
        ...(streetsOnly ? { includedPrimaryTypes: STREET_TYPES } : {}),
        ...(sessionToken ? { sessionToken } : {}),
      }),
      cache: 'no-store',
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      log('error', 'google_places_autocomplete', 'rejected', { httpStatus: response.status, error: detail.slice(0, 300) });
      return NextResponse.json({ suggestions: [] });
    }

    const data = (await response.json()) as AutocompleteResponse;
    const suggestions = (data.suggestions ?? [])
      .map((s) => ({ text: s.placePrediction?.text?.text, placeId: s.placePrediction?.placeId }))
      .filter((s): s is { text: string; placeId: string | undefined } => Boolean(s.text))
      .map((s) => ({ text: s.text, placeId: s.placeId ?? null }));
    return NextResponse.json({ suggestions });
  } catch (error) {
    log('error', 'google_places_autocomplete', 'request_failed', errorFields(error));
    return NextResponse.json({ suggestions: [] });
  }
}
