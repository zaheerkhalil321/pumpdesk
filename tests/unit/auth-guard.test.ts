import { describe, expect, it } from 'vitest';

import { guardRoute, hasFullSession, hasPasskeyAmr, mfaReturnPath, mfaStep } from '@/lib/auth/guard';
import { biometricName, defaultDeviceLabel } from '@/lib/auth/passkey-service';

const USER = '0b0f3f5e-2f1a-4a43-9a43-6f7f7e2b2a11';
const passwordOnly = { sub: USER, aal: 'aal1', amr: [{ method: 'password', timestamp: 1 }] };
const withCode = { sub: USER, aal: 'aal2' };
const withPasskey = { sub: USER, aal: 'aal1', amr: [{ method: 'passkey', timestamp: 1 }] };
const withWebAuthn = { sub: USER, aal: 'aal1', amr: [{ method: 'webauthn', timestamp: 1 }] };

describe('guardRoute', () => {
  it('lets anyone reach the sign-in and password reset pages', () => {
    for (const path of ['/login', '/forgot-password', '/reset-password', '/auth/confirm']) {
      expect(guardRoute(path, null)).toBe('allow');
      expect(guardRoute(path, passwordOnly)).toBe('allow');
    }
  });

  it('sends signed-out visitors to sign-in, including the code screen', () => {
    expect(guardRoute('/schedule', null)).toBe('login');
    expect(guardRoute('/mfa', undefined)).toBe('login');
    expect(guardRoute('/schedule', { sub: '' })).toBe('login');
  });

  it('keeps a password-only session on the code screen', () => {
    expect(guardRoute('/schedule', passwordOnly)).toBe('mfa');
    expect(guardRoute('/settings', passwordOnly)).toBe('mfa');
    expect(guardRoute('/api/places/details', passwordOnly)).toBe('mfa');
    expect(guardRoute('/', passwordOnly)).toBe('mfa');
    expect(guardRoute('/mfa', passwordOnly)).toBe('allow');
  });

  it('treats a missing or odd aal claim as password-only', () => {
    expect(guardRoute('/schedule', { sub: USER })).toBe('mfa');
    expect(guardRoute('/schedule', { sub: USER, aal: 'AAL2' })).toBe('mfa');
  });

  it('does not match look-alike paths', () => {
    expect(guardRoute('/login-history', passwordOnly)).toBe('mfa');
    expect(guardRoute('/mfaish', passwordOnly)).toBe('mfa');
  });

  it('lets a session that passed the code step through', () => {
    expect(guardRoute('/schedule', withCode)).toBe('allow');
    expect(guardRoute('/mfa', withCode)).toBe('allow');
  });

  it('lets a verified Face ID / Touch ID passkey session through without asking for TOTP', () => {
    expect(guardRoute('/schedule', withPasskey)).toBe('allow');
    expect(guardRoute('/settings', withWebAuthn)).toBe('allow');
  });
});

describe('hasFullSession', () => {
  it('needs a user plus either aal2 or a verified passkey', () => {
    expect(hasFullSession(withCode)).toBe(true);
    expect(hasFullSession(withPasskey)).toBe(true);
    expect(hasFullSession(withWebAuthn)).toBe(true);
    expect(hasFullSession(passwordOnly)).toBe(false);
    expect(hasFullSession({ aal: 'aal2' })).toBe(false);
    expect(hasFullSession({ amr: [{ method: 'passkey' }] })).toBe(false);
    expect(hasFullSession(null)).toBe(false);
  });
});

describe('hasPasskeyAmr', () => {
  it('matches passkey and webauthn AMR entries only', () => {
    expect(hasPasskeyAmr([{ method: 'passkey' }])).toBe(true);
    expect(hasPasskeyAmr([{ method: 'mfa/webauthn' }])).toBe(true);
    expect(hasPasskeyAmr(['webauthn'])).toBe(true);
    expect(hasPasskeyAmr([{ method: 'password' }])).toBe(false);
    expect(hasPasskeyAmr(null)).toBe(false);
  });
});

describe('defaultDeviceLabel', () => {
  it('creates a readable label from common user agents', () => {
    expect(
      defaultDeviceLabel(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
      ),
    ).toBe('Mac (Safari)');
    expect(
      defaultDeviceLabel(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      ),
    ).toBe('iPhone (Safari)');
    expect(defaultDeviceLabel('')).toBe('This device');
  });
});

describe('biometricName', () => {
  it('names the unlock each device uses', () => {
    expect(biometricName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('Face ID');
    expect(biometricName('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('Touch ID');
    expect(biometricName('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('Windows Hello');
    expect(biometricName('Mozilla/5.0 (X11; Linux x86_64)')).toBe('Face ID / Touch ID');
  });
});

describe('mfaStep', () => {
  it('asks for a code when the user has a verified app', () => {
    expect(mfaStep(passwordOnly, true)).toBe('verify');
  });

  it('sets up an app when the user has none yet', () => {
    expect(mfaStep(passwordOnly, false)).toBe('enroll');
  });

  it('is done once the session is aal2', () => {
    expect(mfaStep(withCode, true)).toBe('done');
  });
});

describe('mfaReturnPath', () => {
  it('only returns to known pages', () => {
    expect(mfaReturnPath('/reset-password')).toBe('/reset-password');
    expect(mfaReturnPath('//evil.example')).toBe('/schedule');
    expect(mfaReturnPath('https://evil.example')).toBe('/schedule');
    expect(mfaReturnPath('/settings')).toBe('/schedule');
    expect(mfaReturnPath(['/reset-password'])).toBe('/schedule');
    expect(mfaReturnPath(undefined)).toBe('/schedule');
  });
});

describe("mfaStep before a password change", () => {
  const passkey = { sub: "u1", aal: "aal1", amr: [{ method: "passkey" }] };

  it("asks someone who came in with a passkey for the code, which Supabase needs", () => {
    expect(mfaStep(passkey, true, true)).toBe("verify");
    expect(mfaStep({ ...passkey, aal: "aal2" }, true, true)).toBe("done");
  });

  it("changes nothing elsewhere, or for someone with no authenticator app", () => {
    expect(mfaStep(passkey, true)).toBe("done");
    expect(mfaStep(passkey, false, true)).toBe("done");
  });
});
