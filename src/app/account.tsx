import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useGame } from '@/data/store';
import { AutoCarryPanel } from '@/todo/components';
import { ConfirmModal } from '@/hud/confirm-modal';
import { HUD } from '@/hud/palette';
import { Button, Card, CardTitle, Field, Panel, Screen, SECTION_GAP, SectionIntro, T, TextAction } from '@/hud/ui';
import { disconnectCalendar, syncCalendar, useCalendar } from '@/integrations/use-calendar';
import { supabase } from '@/lib/supabase';

function SignIn() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  if (!supabase) {
    return (
      <Panel title="Profile">
        <Card>
          <CardTitle>Local mode</CardTitle>
          <T muted variant="label">
            Everything is saved on this device. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to turn on sign-in and sync.
          </T>
        </Card>
      </Panel>
    );
  }
  const client = supabase;
  return (
    <Panel title="Sign in">
      <SectionIntro>Sign in to sync your progress across devices.</SectionIntro>
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <Button
        label="Email Me a Sign-In Link"
        color={HUD.pink}
        filled
        width="auto"
        onPress={async () => {
          setStatus('Sending…');
          const { error } = await client.auth.signInWithOtp({ email: email.trim() });
          setStatus(error ? error.message : 'Check your inbox for the link.');
        }}
      />
      {status ? <T muted variant="label">{status}</T> : null}
    </Panel>
  );
}

function GoogleCalendarPanel() {
  const { dispatch } = useGame();
  const cal = useCalendar();
  const [disconnecting, setDisconnecting] = useState(false);
  return (
    <Panel title="Google Calendar">
      <SectionIntro>GTA IRL reads today's events. It only changes your calendar when you save an Edit on an appointment in Missions.</SectionIntro>
      {!cal.supported ? (
        <Card>
          <CardTitle>Web only for now</CardTitle>
          <T muted variant="label">Calendar import works in the web app for now. The phone version arrives with the phone build.</T>
        </Card>
      ) : !cal.configured ? (
        <Card>
          <CardTitle>Not set up</CardTitle>
          <T muted variant="label">Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in .env.local to your Google OAuth client ID, then restart the app.</T>
        </Card>
      ) : cal.connected ? (
        <Card>
          <CardTitle color={HUD.success}>Connected</CardTitle>
          <T variant="label">Today's appointments import into Missions automatically, and you can edit them there.</T>
          <TextAction label="Disconnect" a11y="Disconnect Google Calendar" onPress={() => setDisconnecting(true)} />
        </Card>
      ) : (
        <Button label={cal.syncing ? 'Connecting…' : '+ Connect Calendar'} color={HUD.pink} filled width="60%" onPress={() => syncCalendar(dispatch, true)} />
      )}
      <ConfirmModal
        visible={disconnecting}
        title="Disconnect?"
        message="Stop importing today's appointments from Google Calendar? You can connect again any time."
        confirmLabel="Disconnect"
        onCancel={() => setDisconnecting(false)}
        onConfirm={() => {
          setDisconnecting(false);
          disconnectCalendar();
        }}
      />
      {cal.error ? (
        <T variant="caption" color={HUD.heat}>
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
  const [editing, setEditing] = useState(false);
  const save = () => {
    dispatch({ type: 'setHome', address });
    setEditing(false);
  };
  return (
    <Panel title="Home">
      <SectionIntro>Marked on the Map. Routes start here when your location isn't shared.</SectionIntro>
      {state.homeAddress && !dirty && !editing ? (
        <Card>
          <T variant="label">{state.homeAddress}</T>
          <View style={{ flexDirection: 'row', gap: 18 }}>
            <TextAction label="Edit" a11y="Edit home address" onPress={() => setEditing(true)} />
            <TextAction label="Clear" a11y="Clear home address" onPress={() => dispatch({ type: 'setHome', address: '' })} />
          </View>
        </Card>
      ) : (
        <>
          <Field
            label="Home address"
            value={address}
            onChangeText={setAddress}
            placeholder="123 Main St, City, ST"
            autoComplete="street-address"
            onSubmitEditing={save}
          />
          <Button label="Save home" color={HUD.pink} filled width="50%" onPress={save} />
        </>
      )}
    </Panel>
  );
}

export default function AccountScreen() {
  const { dispatch } = useGame();
  const [session, setSession] = useState<Session | null>(null);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <Screen gap={SECTION_GAP}>
      {session ? (
        <Panel title="Profile">
          <Card>
            <CardTitle>Signed in</CardTitle>
            <T variant="label">{session.user.email}</T>
            <TextAction label="Sign out" onPress={() => supabase?.auth.signOut()} />
          </Card>
        </Panel>
      ) : (
        <SignIn />
      )}
      <HomePanel />
      <GoogleCalendarPanel />
      <AutoCarryPanel />
      <Panel title="Data">
        <SectionIntro>Clears everything logged on this device.</SectionIntro>
        <Button label="Reset local data" color={HUD.health} width="60%" onPress={() => setResetting(true)} />
        <ConfirmModal
          visible={resetting}
          title="Reset everything?"
          message="This wipes your missions, stories, XP and settings on this device. It can't be undone."
          confirmLabel="Reset"
          onCancel={() => setResetting(false)}
          onConfirm={() => {
            setResetting(false);
            dispatch({ type: 'reset' });
          }}
        />
      </Panel>
    </Screen>
  );
}
