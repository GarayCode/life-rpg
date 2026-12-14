import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

import { useGame } from '@/data/store';
import { AutoCarryPanel } from '@/todo/components';
import { HUD } from '@/hud/palette';
import { Button, Field, Panel, Screen, T } from '@/hud/ui';
import { disconnectCalendar, syncCalendar, useCalendar } from '@/integrations/use-calendar';
import { supabase } from '@/lib/supabase';

function SignIn() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  if (!supabase) {
    return (
      <Panel title="Account">
        <T>Local mode</T>
        <T muted size={13}>
          Everything is saved on this device. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to turn on sign-in and sync.
        </T>
      </Panel>
    );
  }
  const client = supabase;
  return (
    <Panel title="Sign in">
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <Button
        label="Email me a sign-in link"
        onPress={async () => {
          setStatus('Sending…');
          const { error } = await client.auth.signInWithOtp({ email: email.trim() });
          setStatus(error ? error.message : 'Check your inbox for the link.');
        }}
      />
      {status ? <T muted size={13}>{status}</T> : null}
    </Panel>
  );
}

function GoogleCalendarPanel() {
  const { dispatch } = useGame();
  const cal = useCalendar();
  return (
    <Panel title="Google Calendar">
      {!cal.supported ? (
        <T muted size={13}>Calendar import works in the web app for now. The phone version arrives with the phone build.</T>
      ) : !cal.configured ? (
        <T muted size={13}>
          Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in .env.local to your Google OAuth client ID, then restart the app.
        </T>
      ) : cal.connected ? (
        <>
          <T>Connected (read-only). Today's appointments import into Missions automatically.</T>
          <Button label="Disconnect" color={HUD.muted} onPress={disconnectCalendar} />
        </>
      ) : (
        <>
          <T muted size={13}>Read-only: GTA IRL can see today's events but never changes your calendar.</T>
          <Button label={cal.syncing ? 'Connecting…' : 'Connect Google Calendar'} onPress={() => syncCalendar(dispatch, true)} />
        </>
      )}
      {cal.error ? (
        <T size={12} color={HUD.heat}>
          {cal.error}
        </T>
      ) : null}
    </Panel>
  );
}

function HomePanel() {
  const { state, dispatch } = useGame();
  const [address, setAddress] = useState(state.homeAddress);
  useEffect(() => setAddress(state.homeAddress), [state.homeAddress]);
  const dirty = address.trim() !== state.homeAddress;
  return (
    <Panel title="Home">
      <Field
        label="Home address"
        value={address}
        onChangeText={setAddress}
        placeholder="123 Main St, City, ST"
        autoComplete="street-address"
        onSubmitEditing={() => dispatch({ type: 'setHome', address })}
      />
      <Button label="Save home" color={HUD.pink} onPress={() => dispatch({ type: 'setHome', address })} />
      {state.homeAddress && !dirty ? (
        <T muted size={13}>Marked on the Map. Routes start here when your location isn't shared.</T>
      ) : null}
      {state.homeAddress ? (
        <Button label="Clear" small color={HUD.muted} onPress={() => dispatch({ type: 'setHome', address: '' })} />
      ) : null}
    </Panel>
  );
}

export default function AccountScreen() {
  const { dispatch } = useGame();
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <Screen>
      {session ? (
        <Panel title="Account">
          <T>Signed in as {session.user.email}</T>
          <Button label="Sign out" onPress={() => supabase?.auth.signOut()} />
        </Panel>
      ) : (
        <SignIn />
      )}
      <HomePanel />
      <GoogleCalendarPanel />
      <AutoCarryPanel />
      <Panel title="Data">
        <T muted size={13}>Clears everything logged on this device.</T>
        <Button label="Reset local data" color={HUD.heat} onPress={() => dispatch({ type: 'reset' })} />
      </Panel>
    </Screen>
  );
}
