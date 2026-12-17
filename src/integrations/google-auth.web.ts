import { CALENDAR_SCOPE } from './google-calendar';

/** Web: Google Identity Services token client. Tokens live in memory only and last about an hour. */
export const googleAuthSupported = true;

type TokenResponse = { access_token?: string; expires_in?: number; error?: string; error_description?: string };
type TokenClient = { requestAccessToken: (o?: { prompt?: string }) => void };
type GoogleOAuth2 = {
  initTokenClient: (cfg: {
    client_id: string;
    scope: string;
    callback: (r: TokenResponse) => void;
    error_callback?: (e: { type?: string; message?: string }) => void;
  }) => TokenClient;
  revoke: (token: string, done?: () => void) => void;
};
type GoogleGlobal = { accounts: { oauth2: GoogleOAuth2 } };

let loading: Promise<GoogleGlobal> | null = null;

function loadGis(): Promise<GoogleGlobal> {
  const existing = (globalThis as unknown as { google?: GoogleGlobal }).google;
  if (existing?.accounts?.oauth2) return Promise.resolve(existing);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => resolve((globalThis as unknown as { google: GoogleGlobal }).google);
      s.onerror = () => {
        loading = null;
        reject(new Error('Could not load Google sign-in'));
      };
      document.head.appendChild(s);
    });
  }
  return loading;
}

/**
 * Gets a calendar token (read and edit events). `interactive` shows Google's consent popup; otherwise it tries a
 * silent refresh, which only works after the user has granted access once in this browser.
 */
export async function requestCalendarToken(clientId: string, interactive: boolean): Promise<{ token: string; expiresAt: number }> {
  const google = await loadGis();
  return new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: CALENDAR_SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) reject(new Error(r.error_description ?? r.error ?? 'Google sign-in failed'));
        else resolve({ token: r.access_token, expiresAt: Date.now() + (r.expires_in ?? 3600) * 1000 - 60_000 });
      },
      error_callback: (e) => reject(new Error(e.message ?? e.type ?? 'Google sign-in was closed')),
    });
    client.requestAccessToken({ prompt: interactive ? 'consent' : '' });
  });
}

export function revokeCalendarToken(token: string) {
  (globalThis as unknown as { google?: GoogleGlobal }).google?.accounts.oauth2.revoke(token);
}
