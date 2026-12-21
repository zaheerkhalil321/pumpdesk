import 'server-only';

import { log } from '@/server/log';

export interface TwilioReply {
  sid?: string;
  code?: number;
  message?: string;
}

export interface TwilioOutcome {
  status: 'queued' | 'failed' | 'dry_run';
  providerSid: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

/** The Twilio keys, or null when they are not set (local development without a Twilio account). */
function twilioConfig() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const apiKeySid = process.env.TWILIO_API_KEY_SID;
  const apiKeySecret = process.env.TWILIO_API_KEY_SECRET;
  const from = process.env.TWILIO_FROM_NUMBER;

  // A restricted API key is preferred; the account's auth token is the fallback.
  const user = apiKeySid && apiKeySecret ? apiKeySid : accountSid;
  const password = apiKeySid && apiKeySecret ? apiKeySecret : process.env.TWILIO_AUTH_TOKEN;
  if (!accountSid || !user || !password || !from) return null;
  return { accountSid, user, password, from };
}

/**
 * Creates a Twilio resource ("Messages" or "Calls"). With no keys set nothing is sent. In development the
 * outcome is then `dry_run`, so the whole flow can be tried without a Twilio account. On the live site it is
 * `failed`: a customer got nothing, so the text must be tried again and show as not sent. TWILIO_DRY_RUN=true
 * keeps the dry run in a production build on this computer.
 */
export async function twilioCreate(
  resource: 'Messages' | 'Calls',
  params: (from: string) => Record<string, string>,
): Promise<TwilioOutcome> {
  const config = twilioConfig();
  if (!config) {
    if (process.env.NODE_ENV === 'production' && process.env.TWILIO_DRY_RUN !== 'true') {
      log('error', 'twilio', 'not_configured', { resource });
      return { status: 'failed', providerSid: null, errorCode: 'not_configured', errorMessage: 'Texting is not set up on this site.' };
    }
    log('info', 'twilio', 'dry_run', { resource });
    return { status: 'dry_run', providerSid: null, errorCode: null, errorMessage: null };
  }

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${config.accountSid}/${resource}.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.user}:${config.password}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams(params(config.from)),
      cache: 'no-store',
    },
  );
  const reply = (await response.json().catch(() => ({}))) as TwilioReply;

  if (!response.ok || !reply.sid) {
    log('error', 'twilio', 'rejected', {
      resource,
      httpStatus: response.status,
      twilioCode: reply.code ? String(reply.code) : null,
      error: (reply.message ?? 'no message').slice(0, 300),
    });
    return {
      status: 'failed',
      providerSid: null,
      errorCode: reply.code ? String(reply.code) : String(response.status),
      errorMessage: (reply.message ?? 'Twilio did not accept the request').slice(0, 300),
    };
  }
  return { status: 'queued', providerSid: reply.sid, errorCode: null, errorMessage: null };
}
