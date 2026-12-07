import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

import { useGame } from '@/data/store';
import { HUD } from '@/hud/palette';
import { Button, Field, Panel, Screen, T } from '@/hud/ui';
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
      <Panel title="Data">
        <T muted size={13}>Clears everything logged on this device.</T>
        <Button label="Reset local data" color={HUD.heat} onPress={() => dispatch({ type: 'reset' })} />
      </Panel>
    </Screen>
  );
}
