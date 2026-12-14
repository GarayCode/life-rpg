import { useMemo, useState } from 'react';
import { Linking, View } from 'react-native';

import { useGame } from '@/data/store';
import type { Mission } from '@/game/missions';
import { HUD, STAT_LABELS } from '@/hud/palette';
import { StatIcon } from '@/hud/stat-icon';
import { Button, Card, Field, Panel, SectionIntro, T, styles } from '@/hud/ui';
import { formatHM } from '@/todo/quick-add';
import { useWeather } from '@/weather/use-weather';

import { defaultView, eveningDebrief, morningBriefing, todaysMissions, type AgendaItem } from './briefing';
import { applyActions, askAssistant, type ChatTurn } from './chat';
import { ASSISTANT } from './flags';
import { planDay, type Slotted } from './schedule';
import { nearbySupported, useNearby } from './use-nearby';

function AgendaRow({ item }: { item: AgendaItem }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <StatIcon stat={item.stat} />
      <View style={{ width: 64 }}>
        <T variant="label" color={item.time ? HUD.header : HUD.muted}>
          {item.time ? formatHM(item.time) : 'Any time'}
        </T>
      </View>
      <View style={{ flex: 1 }}>
        <T variant="label">
          {item.focus ? '★ ' : ''}
          {item.title}
        </T>
        {item.place ? (
          <T muted variant="caption">
            📍 {item.place}
          </T>
        ) : null}
      </View>
      <T variant="label" color={HUD.pink}>
        +{item.xp}
      </T>
    </View>
  );
}

function Morning() {
  const { state, today } = useGame();
  const weather = useWeather(state.homeAddress);
  const b = morningBriefing(state, today, new Date(), weather.forecast);
  return (
    <View style={{ gap: 10 }}>
      <T bold>{b.greeting}.</T>
      <T muted variant="label">
        {b.summary}
        {b.xpOnBoard ? ` ${b.xpOnBoard} XP up for grabs.` : ''}
      </T>
      {b.weather ? (
        <Card gap={4} noAccent>
          <T variant="label">{b.weather}</T>
          {b.tip ? (
            <T muted variant="caption">
              {b.tip}
            </T>
          ) : null}
        </Card>
      ) : null}
      {b.agenda.length ? <View style={{ gap: 8 }}>{b.agenda.map((a) => <AgendaRow key={a.id} item={a} />)}</View> : null}
      {b.routeUrl ? (
        <Button small label={`Route ${b.stops.length} stop${b.stops.length === 1 ? '' : 's'} in Google Maps`} color={HUD.skills} onPress={() => Linking.openURL(b.routeUrl!)} />
      ) : null}
    </View>
  );
}

function Evening() {
  const { state, today, daily } = useGame();
  const d = eveningDebrief(state, today, daily);
  return (
    <View style={{ gap: 10 }}>
      <T bold>{d.verdict}</T>
      <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
        <T variant="label">
          <T bold color={HUD.pink}>
            +{d.xp} XP
          </T>{' '}
          today
        </T>
        <T variant="label">{`${d.done.length} done · ${d.left.length} left · ${d.goalsHit.length}/4 goals`}</T>
      </View>
      {d.done.length ? (
        <View style={{ gap: 6 }}>
          <T muted variant="caption">
            DONE
          </T>
          {d.done.map((a) => (
            <AgendaRow key={a.id} item={a} />
          ))}
        </View>
      ) : null}
      {d.left.length ? (
        <View style={{ gap: 6 }}>
          <T muted variant="caption">
            STILL OPEN
          </T>
          {d.left.map((a) => (
            <AgendaRow key={a.id} item={a} />
          ))}
        </View>
      ) : null}
      <Card gap={6} noAccent>
        <T bold variant="label">
          Plan for tomorrow
        </T>
        {d.carrying.length ? <T variant="label">↪ Carrying over: {d.carrying.join(', ')}</T> : null}
        {d.tomorrow.routines.length ? <T variant="label">🔁 Routines: {d.tomorrow.routines.join(', ')}</T> : null}
        {d.tomorrow.booked.map((a) => (
          <AgendaRow key={a.id} item={a} />
        ))}
        <T muted variant="caption">
          {`Lowest today: ${STAT_LABELS[d.weakest]}. Add a ${STAT_LABELS[d.weakest]} mission for tomorrow to balance it.`}
        </T>
      </Card>
    </View>
  );
}

function PlanMyDay() {
  const { state, today, dispatch } = useGame();
  const [plan, setPlan] = useState<{ placed: Slotted[]; unplaced: string[] } | null>(null);
  const [undo, setUndo] = useState<Slotted[] | null>(null);
  const missions = todaysMissions(state, today);
  const untimed = missions.filter((m) => m.status === 'active' && !m.dueTime && !m.startsAt).length;

  const propose = () => {
    const now = new Date();
    setUndo(null);
    setPlan(planDay(missions, now.getHours() * 60 + now.getMinutes()));
  };
  const apply = () => {
    if (!plan) return;
    plan.placed.forEach((p) => dispatch({ type: 'updateMission', date: today, id: p.id, patch: { dueTime: p.dueTime } }));
    setUndo(plan.placed);
    setPlan(null);
  };
  const revert = () => {
    undo?.forEach((p) => dispatch({ type: 'updateMission', date: today, id: p.id, patch: { dueTime: undefined } }));
    setUndo(null);
  };

  return (
    <View style={{ gap: 8 }}>
      {!plan && !undo ? (
        <Button
          small
          label={untimed ? `Plan my day (${untimed} untimed)` : 'Plan my day'}
          color={HUD.xp}
          onPress={propose}
        />
      ) : null}
      {plan ? (
        <Card gap={8} noAccent>
          <T bold variant="label">
            {plan.placed.length ? 'Suggested times, fitted around your appointments' : plan.unplaced.length ? 'No open time left today' : 'Nothing to fit in'}
          </T>
          {plan.placed.map((p) => (
            <T key={p.id} variant="label">
              <T bold color={HUD.header}>
                {formatHM(p.dueTime)}
              </T>
              {`  ${p.title} · ${p.minutes} min`}
            </T>
          ))}
          {plan.unplaced.length ? (
            <T muted variant="caption">
              {plan.placed.length ? "Didn't fit" : 'Still untimed'}: {plan.unplaced.join(', ')}
            </T>
          ) : null}
          {!plan.placed.length && !plan.unplaced.length ? (
            <T muted variant="caption">
              Every open mission already has a time.
            </T>
          ) : null}
          <View style={styles.row}>
            {plan.placed.length ? <Button small filled label="Apply" color={HUD.pink} onPress={apply} /> : null}
            <Button small plain label="Cancel" color={HUD.muted} onPress={() => setPlan(null)} />
          </View>
        </Card>
      ) : null}
      {undo ? (
        <View style={[styles.row, { alignItems: 'center' }]}>
          <T variant="label" color={HUD.success}>
            ✓ Times set on {undo.length} mission{undo.length === 1 ? '' : 's'}.
          </T>
          <Button small plain label="Undo" color={HUD.muted} onPress={revert} />
        </View>
      ) : null}
    </View>
  );
}

function Nearby() {
  const { state, today } = useGame();
  const n = useNearby(state, today);
  if (!nearbySupported()) return null;
  return (
    <View style={{ gap: 6 }}>
      <View style={[styles.row, { alignItems: 'center' }]}>
        <Button small label={n.enabled ? 'Nearby reminders: on' : 'Turn on nearby reminders'} color={n.enabled ? HUD.success : HUD.reputation} onPress={n.toggle} />
      </View>
      <T muted variant="caption">
        {n.enabled
          ? n.watching
            ? `Watching ${n.watching} place${n.watching === 1 ? '' : 's'} on today's missions. You'll get a nudge within about 300 m while the app is open.`
            : 'No mission today has a place yet. Add one with a location to get a nudge when you are close.'
          : 'Get a nudge when you pass a place on today\'s missions ("near the store, pick up groceries").'}
      </T>
      {n.error ? (
        <T variant="caption" color={HUD.heat}>
          {n.error}
        </T>
      ) : null}
      {n.alerts.map((a, i) => (
        <T key={i} variant="label" color={HUD.reputation}>
          📍 {a.metres} m from {a.place.split(',')[0]}: {a.title}
        </T>
      ))}
    </View>
  );
}

type LogLine = ChatTurn & { notes?: string[]; error?: boolean };

function Chat() {
  const { state, today, dispatch } = useGame();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<LogLine[]>([]);

  const send = async () => {
    const msg = text.trim();
    if (!msg || busy) return;
    const history: ChatTurn[] = [...log.filter((l) => !l.error).map(({ role, text: t }) => ({ role, text: t })), { role: 'user', text: msg }];
    setLog((l) => [...l, { role: 'user', text: msg }]);
    setText('');
    setBusy(true);
    const res = await askAssistant(history, state, today, new Date());
    setBusy(false);
    if (!res.ok) return setLog((l) => [...l, { role: 'assistant', text: res.message, error: true }]);
    const notes = applyActions(res.actions, res.refs as Map<string, Mission>, today, dispatch);
    setLog((l) => [...l, { role: 'assistant', text: res.reply, notes }]);
  };

  if (!open) return <Button small label="Ask the assistant" color={HUD.reputation} onPress={() => setOpen(true)} />;
  return (
    <Card gap={8} noAccent>
      <T bold variant="label">
        Ask the assistant
      </T>
      {!log.length ? (
        <T muted variant="caption">
          {`Try "move laundry to Saturday", "break down taxes into steps", "make the dentist call high priority" or "what's next?".`}
        </T>
      ) : null}
      {log.map((l, i) => (
        <View key={i} style={{ alignSelf: l.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '90%', gap: 2 }}>
          <T variant="label" color={l.role === 'user' ? HUD.header : l.error ? HUD.heat : HUD.text}>
            {l.text}
          </T>
          {l.notes?.map((n, j) => (
            <T key={j} variant="caption" color={HUD.success}>
              ✓ {n}
            </T>
          ))}
        </View>
      ))}
      {busy ? (
        <T muted variant="caption">
          Thinking…
        </T>
      ) : null}
      <View style={[styles.row, { alignItems: 'flex-end' }]}>
        <Field label="Message" placeholder="Move gym to 7am" value={text} onChangeText={setText} onSubmitEditing={send} returnKeyType="send" />
        <Button small filled label="Send" color={HUD.reputation} onPress={send} />
      </View>
      <Button small plain label="Close" color={HUD.muted} onPress={() => setOpen(false)} />
    </Card>
  );
}

/** The personal assistant on the HUD: morning briefing, evening debrief, Plan my day, nearby reminders and chat. */
export function AssistantPanel() {
  const initial = useMemo(() => defaultView(new Date().getHours()), []);
  const [view, setView] = useState<'morning' | 'evening'>(initial);
  return (
    <Panel title="Assistant">
      {ASSISTANT.briefing ? (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button small label="Morning" color={view === 'morning' ? HUD.header : HUD.muted} onPress={() => setView('morning')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button small label="Evening" color={view === 'evening' ? HUD.header : HUD.muted} onPress={() => setView('evening')} />
            </View>
          </View>
          {view === 'morning' ? <Morning /> : <Evening />}
        </>
      ) : (
        <SectionIntro>Your day, planned and on track.</SectionIntro>
      )}
      {ASSISTANT.scheduling ? <PlanMyDay /> : null}
      {ASSISTANT.nearby ? <Nearby /> : null}
      {ASSISTANT.chat ? <Chat /> : null}
    </Panel>
  );
}
