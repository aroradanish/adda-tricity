import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type Auth,
  type User,
} from "firebase/auth";

/* Your Firebase web app config — these values are public by design (they only
   identify the project; all access rules live in Firebase Security Rules). */
const firebaseConfig = {
  apiKey: "AIzaSyCDKvDDHO6yFSh2Y08OAuOS4ehpXgcGFzo",
  authDomain: "adda-dc8c2.firebaseapp.com",
  projectId: "adda-dc8c2",
  storageBucket: "adda-dc8c2.firebasestorage.app",
  messagingSenderId: "687600126026",
  appId: "1:687600126026:web:f5b9fa8e61029621be3eb3",
  measurementId: "G-WVM1D61RH0",
};

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

export const app: FirebaseApp = initializeApp(firebaseConfig);
export const auth: Auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

/* Resolve once Firebase has restored any persisted session, so API calls never
   race the auth bootstrap and accidentally go out unauthenticated. */
let readyMark!: () => void;
export const authReady = new Promise<void>((resolve) => {
  readyMark = resolve;
});
onAuthStateChanged(auth, () => readyMark(), () => readyMark());

/** Bearer token for the current Firebase user, or null when signed out.
    `force` mints a new token after the server rejected the old one. */
export async function bearerToken(force = false): Promise<string | null> {
  /* A blocked or slow Firebase SDK must never stall every API call: wait for
     the restored session, but only for a moment, then send the request. */
  await Promise.race([authReady, new Promise<void>((resolve) => setTimeout(resolve, 1500))]);
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken(force);
  } catch {
    return null;
  }
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signUpEmail(email: string, password: string, name: string) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name.trim()) await updateProfile(cred.user, { displayName: name.trim() });
  /* mint a fresh ID token so the Worker sees the name we just set (the cached
     one was minted before updateProfile and would show the email prefix) */
  await cred.user.getIdToken(true).catch(() => null);
  return cred;
}

export async function signInGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function updateDisplayName(name: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in first.");
  await updateProfile(user, { displayName: name.trim() });
  /* refresh the token so the Worker sees the new name too */
  await user.getIdToken(true).catch(() => null);
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutAll(): Promise<void> {
  try {
    await firebaseSignOut(auth);
  } catch {
    /* nothing to recover from — local session is already gone */
  }
}

/** Turn Firebase error codes into copy a Tricity human can act on. */
export function authError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code ?? "";
  switch (code) {
    case "auth/operation-not-allowed":
      return "That sign-in method isn't switched on yet. Enable it in Firebase Console → Authentication → Sign-in method.";
    case "auth/unauthorized-domain":
      return "This domain isn't allowed yet. Add it in Firebase Console → Authentication → Settings → Authorized domains.";
    case "auth/email-already-in-use":
      return "That email already has an account — switch to Sign in.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Email or password doesn't match. Try again.";
    case "auth/invalid-email":
      return "That doesn't look like a valid email address.";
    case "auth/weak-password":
      return "Password needs at least 6 characters.";
    case "auth/too-many-requests":
      return "Too many attempts — wait a minute and try again.";
    case "auth/network-request-failed":
      return "Network unreachable — check your connection.";
    case "auth/popup-blocked":
      return "Your browser blocked the sign-in popup. Allow popups for this site and retry.";
    case "auth/popup-closed-by-user":
      return "Sign-in window was closed before it finished.";
    case "auth/account-exists-with-different-credential":
      return "That email is already registered with a different sign-in method.";
    default:
      return (err as Error | null)?.message || "Something went wrong — try again.";
  }
}
