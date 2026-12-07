import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export interface AuthSession {
  userId: string;
  username: string;
  accessToken: string;
  role: 'member' | 'maintainer' | 'admin';
  provider: 'github' | 'token';
}

interface AuthContextValue {
  session: AuthSession | null;
  loading: boolean;
  isSupabaseConfigured: boolean;
  signInWithGitHub: () => Promise<void>;
  signInWithToken: (token: string, username?: string) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const LOCAL_TOKEN_KEY = 'kdesk_auth_token';
const LOCAL_USER_KEY = 'kdesk_auth_user';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (supabase) {
      supabase.auth.getSession().then(({ data }) => {
        if (data.session) {
          setSession({
            userId: data.session.user.id,
            username:
              (data.session.user.user_metadata?.user_name as string | undefined) ??
              data.session.user.email ??
              'github-user',
            accessToken: data.session.access_token,
            role: 'member',
            provider: 'github',
          });
        }
        setLoading(false);
      });

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((_event, nextSession) => {
        if (nextSession) {
          setSession({
            userId: nextSession.user.id,
            username:
              (nextSession.user.user_metadata?.user_name as string | undefined) ??
              nextSession.user.email ??
              'github-user',
            accessToken: nextSession.access_token,
            role: 'member',
            provider: 'github',
          });
        } else {
          setSession(null);
        }
      });

      return () => subscription.unsubscribe();
    }

    const storedToken = localStorage.getItem(LOCAL_TOKEN_KEY);
    const storedUser = localStorage.getItem(LOCAL_USER_KEY);
    if (storedToken) {
      setSession({
        userId: 'token-user',
        username: storedUser ?? 'developer',
        accessToken: storedToken,
        role: 'member',
        provider: 'token',
      });
    }
    setLoading(false);
    return undefined;
  }, []);

  const signInWithGitHub = async () => {
    if (!supabase) return;
    await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo: window.location.origin },
    });
  };

  const signInWithToken = (token: string, username = 'developer') => {
    const trimmed = token.trim();
    if (!trimmed) return;
    localStorage.setItem(LOCAL_TOKEN_KEY, trimmed);
    localStorage.setItem(LOCAL_USER_KEY, username);
    setSession({
      userId: 'token-user',
      username,
      accessToken: trimmed,
      role: 'member',
      provider: 'token',
    });
  };

  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    localStorage.removeItem(LOCAL_TOKEN_KEY);
    localStorage.removeItem(LOCAL_USER_KEY);
    setSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        loading,
        isSupabaseConfigured,
        signInWithGitHub,
        signInWithToken,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
