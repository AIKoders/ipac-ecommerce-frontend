/**
 * The sign-in port: request a code, verify it, read or end the session.
 */
import type { Session } from '../domain';

export interface AuthPort {
  getSession(): Promise<Session | null>;
  /** Emails a 6-digit sign-in code. Shoppers have no passwords. */
  requestCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<Session>;
  signOut(): Promise<void>;
  /** Hears the session change somewhere else (another tab signing in or out). Returns the unsubscribe. */
  watch(listener: (session: Session | null) => void): () => void;
}
