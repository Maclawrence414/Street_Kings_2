import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { auth, firebasePublicInfo, googleProvider } from '../firebase';
import { setOnlineStatus } from '../services/firebaseProfileService';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  authError: string | null;
  authErrorCode: string | null;
  clearAuthError: () => void;
  getIdToken: () => Promise<string | null>;
  loginWithGoogle: () => Promise<User>;
  loginWithEmail: (email: string, password: string) => Promise<User>;
  registerWithEmail: (username: string, email: string, password: string) => Promise<User>;
  resendVerificationEmail: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatAuthError(error: unknown): { code: string; message: string } {
  const code = (error as { code?: string })?.code || '';
  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'unknown-host';

  switch (code) {
    case 'auth/unauthorized-domain':
      return {
        code,
        message: `Unauthorized domain "${hostname}" for Firebase project "${firebasePublicInfo.projectId}" (${firebasePublicInfo.authDomain}). Add "${hostname}" under Firebase Console → Authentication → Settings → Authorized domains, or switch to your target Firebase project.`,
      };
    case 'auth/invalid-email':
      return { code, message: 'Please enter a valid email address.' };
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return { code, message: 'Incorrect email or password.' };
    case 'auth/email-already-in-use':
      return { code, message: 'An account with this email already exists.' };
    case 'auth/weak-password':
      return { code, message: 'Password must be at least 6 characters.' };
    case 'auth/popup-closed-by-user':
      return { code, message: 'Google sign-in popup was closed before completing.' };
    case 'auth/popup-blocked':
      return { code, message: 'Browser blocked the Google sign-in popup. Allow popups for this site and try again.' };
    case 'auth/cancelled-popup-request':
      return { code, message: 'A previous Google sign-in popup was still pending. Please try again.' };
    case 'auth/operation-not-allowed':
      return {
        code,
        message: `Email/Password sign-in is currently disabled on Firebase project "${firebasePublicInfo.projectId}". Enable Email/Password under Authentication → Sign-in method, or use Google Sign-In.`,
      };
    default:
      return {
        code: code || 'auth/unknown',
        message: error instanceof Error ? error.message : 'Authentication failed.',
      };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setAuthErrorCode(null);
  }, []);

  const getIdToken = useCallback(async (): Promise<string | null> => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  }, []);

  const loginWithGoogle = useCallback(async () => {
    clearAuthError();
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return cred.user;
    } catch (err) {
      const formatted = formatAuthError(err);
      setAuthError(formatted.message);
      setAuthErrorCode(formatted.code);
      throw new Error(formatted.message);
    }
  }, [clearAuthError]);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      clearAuthError();
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        return cred.user;
      } catch (err) {
        const formatted = formatAuthError(err);
        setAuthError(formatted.message);
        setAuthErrorCode(formatted.code);
        throw new Error(formatted.message);
      }
    },
    [clearAuthError]
  );

  const registerWithEmail = useCallback(
    async (username: string, email: string, password: string) => {
      clearAuthError();
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: username.trim().slice(0, 24) });
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Ignore verification email rate limits
        }
        return cred.user;
      } catch (err) {
        const formatted = formatAuthError(err);
        setAuthError(formatted.message);
        setAuthErrorCode(formatted.code);
        throw new Error(formatted.message);
      }
    },
    [clearAuthError]
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  }, []);

  const logout = useCallback(async () => {
    if (auth.currentUser) {
      await setOnlineStatus(auth.currentUser.uid, false, '');
    }
    await signOut(auth);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        authError,
        authErrorCode,
        clearAuthError,
        getIdToken,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        resendVerificationEmail,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
