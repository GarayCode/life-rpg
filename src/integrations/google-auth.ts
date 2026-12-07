/** Native builds: Google sign-in arrives with the phone dev build (M1). */
export const googleAuthSupported = false;

export async function requestCalendarToken(_clientId: string, _interactive: boolean): Promise<{ token: string; expiresAt: number }> {
  throw new Error('Google Calendar sign-in is available in the web app for now.');
}

export function revokeCalendarToken(_token: string) {}
