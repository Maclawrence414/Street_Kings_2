import { getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

// getAuth() automatically uses persistent browser storage (IndexedDB/localStorage) without an unawaited race
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export const firebasePublicInfo = {
  projectId: firebaseConfig.projectId,
  authDomain: firebaseConfig.authDomain,
  appId: firebaseConfig.appId,
  firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
} as const;

export interface FirebaseAuthDiagnostic {
  hostname: string;
  origin: string;
  projectId: string;
  authDomain: string;
  appId: string;
  authorizedDomains: string[];
  isDomainAuthorized: boolean | null;
  lookupError?: string;
  checkedAtMs: number;
}

export function isHostnameMatchedByAuthorizedDomains(hostname: string, authorizedDomains: string[]): boolean {
  const cleanHost = hostname.trim().toLowerCase();
  if (!cleanHost) return false;
  return authorizedDomains.some((domain) => {
    const cleanDomain = domain.trim().toLowerCase();
    if (!cleanDomain) return false;
    const escaped = cleanDomain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`^(.+\\.${escaped}|${escaped})$`, 'i').test(cleanHost);
  });
}

export async function runFirebaseAuthDiagnostic(): Promise<FirebaseAuthDiagnostic> {
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects?key=${encodeURIComponent(firebaseConfig.apiKey)}`
    );
    const data = (await res.json()) as {
      authorizedDomains?: string[];
      error?: { message?: string };
    };

    if (!res.ok || !Array.isArray(data.authorizedDomains)) {
      return {
        hostname,
        origin,
        projectId: firebaseConfig.projectId,
        authDomain: firebaseConfig.authDomain,
        appId: firebaseConfig.appId,
        authorizedDomains: [],
        isDomainAuthorized: null,
        lookupError: data.error?.message || `HTTP ${res.status} querying Firebase Identity Toolkit`,
        checkedAtMs: Date.now(),
      };
    }

    return {
      hostname,
      origin,
      projectId: firebaseConfig.projectId,
      authDomain: firebaseConfig.authDomain,
      appId: firebaseConfig.appId,
      authorizedDomains: data.authorizedDomains,
      isDomainAuthorized: isHostnameMatchedByAuthorizedDomains(hostname, data.authorizedDomains),
      checkedAtMs: Date.now(),
    };
  } catch (err) {
    return {
      hostname,
      origin,
      projectId: firebaseConfig.projectId,
      authDomain: firebaseConfig.authDomain,
      appId: firebaseConfig.appId,
      authorizedDomains: [],
      isDomainAuthorized: null,
      lookupError: err instanceof Error ? err.message : 'Network error checking Firebase authorized domains',
      checkedAtMs: Date.now(),
    };
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const user = auth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid,
      email: user?.email,
      emailVerified: user?.emailVerified,
      isAnonymous: user?.isAnonymous,
      tenantId: user?.tenantId,
      providerInfo:
        user?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration or network connection.');
    }
  }
}

void testConnection();
