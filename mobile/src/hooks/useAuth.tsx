import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, ApiError, Operator, outbox } from '@/api';
import { sentAtFromRetryAfter } from '@/features/otp';
import { toE164 } from '@/lib/phone';
import { asyncStoragePersister, queryClient } from '@/lib/query-client';

interface AuthContextValue {
  operator: Operator | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  pendingPhone: string;
  /** When the last code was sent (ms), for the resend timer; null before the first one. */
  codeSentAt: number | null;
  setPendingPhone: (phone: string) => void;
  sendCode: (phone: string) => Promise<void>;
  verifyCode: (code: string) => Promise<void>;
  signOut: () => Promise<void>;
}

/** The signed-in operator, kept so the app opens signed in when there is no signal at launch. */
const OPERATOR_KEY = '@pumpdesk/operator';
const INSTRUCTIONS_READ_KEY = '@pumpdesk/special-instructions-read';

async function readCachedOperator(): Promise<Operator | null> {
  try {
    const raw = await AsyncStorage.getItem(OPERATOR_KEY);
    return raw ? (JSON.parse(raw) as Operator) : null;
  } catch {
    return null;
  }
}

function cacheOperator(op: Operator | null): void {
  const done = op
    ? AsyncStorage.setItem(OPERATOR_KEY, JSON.stringify(op))
    : AsyncStorage.removeItem(OPERATOR_KEY);
  done.catch(() => undefined);
}

/**
 * Who is signed in at launch. The saved Supabase login stays valid (it refreshes itself), so the
 * operator goes straight to their jobs. Only a login the server no longer accepts sends them to
 * sign-in; no signal, or a server that is down, keeps them signed in with the operator saved last time.
 */
async function loadOperator(): Promise<Operator | null> {
  try {
    const me = await api.getMe();
    cacheOperator(me);
    return me;
  } catch (err) {
    const refused = err instanceof ApiError && (err.code === 'forbidden' || err.code === 'signed_out');
    if (!refused) return readCachedOperator();
    cacheOperator(null);
    return null;
  }
}

/**
 * Takes the operator's jobs, tickets and hours off the phone, so the next person to sign in here never sees
 * them. Unsent work is kept: the outbox holds it under their name until they sign in here again.
 */
async function forgetOperator(): Promise<void> {
  cacheOperator(null);
  await outbox.setOwner(null);
  await queryClient.cancelQueries();
  queryClient.clear();
  await Promise.all([asyncStoragePersister.removeClient(), AsyncStorage.removeItem(INSTRUCTIONS_READ_KEY)]);
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [operator, setOperator] = useState<Operator | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pendingPhone, setPendingPhone] = useState('');
  const [codeSentAt, setCodeSentAt] = useState<number | null>(null);

  useEffect(() => {
    async function loadInitial() {
      try {
        const me = await loadOperator();
        if (me) {
          await outbox.setOwner(me.employeeId, { adoptOlder: true });
          setOperator(me);
        }
      } finally {
        setIsLoading(false);
      }
    }
    loadInitial();
  }, []);

  // The login ended on its own (refresh token expired or revoked): back to sign-in.
  useEffect(
    () =>
      api.onSignedOut(() => {
        setOperator(null);
        forgetOperator().catch(() => undefined);
      }),
    []
  );

  const sendCode = async (phone: string) => {
    const e164 = toE164(phone);
    setPendingPhone(e164);
    try {
      await api.sendCode(e164);
      setCodeSentAt(Date.now());
    } catch (err) {
      // The server refused because a code went out a moment ago: keep the timer honest.
      if (err instanceof ApiError && err.code === 'rate_limited' && err.retryAfterSeconds !== null) {
        setCodeSentAt(sentAtFromRetryAfter(err.retryAfterSeconds, Date.now()));
      }
      throw err;
    }
  };

  const verifyCode = async (code: string) => {
    await api.verifyCode(pendingPhone, code);
    const me = await api.getMe();
    cacheOperator(me);
    await outbox.setOwner(me.employeeId);
    setOperator(me);
  };

  const signOut = async () => {
    try {
      await api.signOut();
    } finally {
      setOperator(null);
      await forgetOperator().catch(() => undefined);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        operator,
        isAuthenticated: !!operator,
        isLoading,
        pendingPhone,
        codeSentAt,
        setPendingPhone,
        sendCode,
        verifyCode,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
