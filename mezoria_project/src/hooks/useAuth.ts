import { useEffect, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../config/supabase';

export type AuthSessionStatus =
  | 'loading'
  | 'authenticated'
  | 'anonymous'
  | 'unavailable'
  | 'error';

export interface UserIdentity {
  id: string;
  email: string | null;
  emailVerified: boolean;
  /**
   * This is display metadata only. It must never be used to grant access.
   * null means the profile-completion state has not been established.
   */
  profileCompleted: boolean | null;
}

export interface AuthState {
  session: Session | null;
  user: User | null;
  identity: UserIdentity | null;
  loading: boolean;
  status: AuthSessionStatus;
  error: string | null;
}

function toUserIdentity(user: User | null): UserIdentity | null {
  if (!user) return null;

  const profileCompleted = user.user_metadata?.profile_completed;
  return {
    id: user.id,
    email: user.email ?? null,
    emailVerified: Boolean(user.email_confirmed_at),
    profileCompleted: typeof profileCompleted === 'boolean' ? profileCompleted : null,
  };
}

export function useAuth(): AuthState {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const authEventReceived = useRef(false);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      authEventReceived.current = true;
      if (!active) return;
      setSession(nextSession);
      setError(null);
      setLoading(false);
    });

    supabase.auth.getSession()
      .then(({ data, error: sessionError }) => {
        if (!active || authEventReceived.current) return;
        if (sessionError) {
          setError('Your session could not be restored. Please sign in again.');
          setLoading(false);
          return;
        }
        setSession(data.session);
        setLoading(false);
      })
      .catch(() => {
        if (!active || authEventReceived.current) return;
        setError('Authentication is temporarily unavailable. Please try again.');
        setLoading(false);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const user = session?.user ?? null;
  const status: AuthSessionStatus = loading
    ? 'loading'
    : !supabase
      ? 'unavailable'
      : error
        ? 'error'
        : user
          ? 'authenticated'
          : 'anonymous';

  return {
    session,
    user,
    identity: toUserIdentity(user),
    loading,
    status,
    error,
  };
}
