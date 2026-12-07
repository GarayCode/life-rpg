/**
 * Day route planner. Appointments with a time keep their order; stops without a time are slotted
 * into the gap where they add the least driving without making you late for anything after them.
 * Pure: drive times come in as a matrix so it can be tested and swapped to another router later.
 */

export type PlanStop = {
  id: string;
  /** Epoch ms; absent for flexible stops. */
  startsAt?: number;
  endsAt?: number;
};

export type Matrix = {
  /** seconds[i][j]: drive time from point i to point j. Point 0 is the start when there is one. */
  seconds: number[][];
  meters: number[][];
};

export type Leg = {
  stopId: string;
  driveSec: number;
  meters: number;
  /** When to leave the previous point (or now). */
  leaveBy: number;
  arrive: number;
  /** Seconds late for a timed stop; 0 when on time. */
  lateBySec: number;
};

export type Plan = { order: string[]; legs: Leg[] };

export const DEFAULT_STAY_MIN = 30;

const MIN = 60_000;

/**
 * Walks a sequence and returns its legs. `idx` maps stop id → matrix index; `from` is the matrix index of
 * the starting point (or null to start at the first stop). Timed stops: leave just in time
 * (start time minus drive time), never before you're free. Flexible stops: leave as soon as you're free.
 */
export function schedule(seq: PlanStop[], idx: Map<string, number>, m: Matrix, from: number | null, now: number): Leg[] {
  const legs: Leg[] = [];
  let at = from;
  let freeAt = now;
  for (const s of seq) {
    const to = idx.get(s.id) as number;
    const drive = at === null ? 0 : m.seconds[at][to];
    const meters = at === null ? 0 : m.meters[at][to];
    let leave = freeAt;
    if (s.startsAt !== undefined) leave = Math.max(freeAt, s.startsAt - drive * 1000);
    const arrive = leave + drive * 1000;
    const late = s.startsAt !== undefined ? Math.max(0, Math.round((arrive - s.startsAt) / 1000)) : 0;
    legs.push({ stopId: s.id, driveSec: drive, meters, leaveBy: leave, arrive, lateBySec: late });
    const begin = s.startsAt !== undefined ? Math.max(arrive, s.startsAt) : arrive;
    const end = s.endsAt !== undefined && s.startsAt !== undefined ? begin + (s.endsAt - s.startsAt) : begin + DEFAULT_STAY_MIN * MIN;
    freeAt = end;
    at = to;
  }
  return legs;
}

const totalDrive = (legs: Leg[]) => legs.reduce((a, l) => a + l.driveSec, 0);
const totalLate = (legs: Leg[]) => legs.reduce((a, l) => a + l.lateBySec, 0);

/**
 * `stops[i]` sits at matrix index `i + offset`, where offset is 1 when there's a start point (index 0).
 * Stops that are already over (endsAt before now) are dropped.
 */
export function planDay(stops: PlanStop[], m: Matrix, hasStart: boolean, now: number): Plan {
  const offset = hasStart ? 1 : 0;
  const idx = new Map(stops.map((s, i) => [s.id, i + offset]));
  const from = hasStart ? 0 : null;
  const live = stops.filter((s) => s.endsAt === undefined || s.endsAt > now);
  let seq = live.filter((s) => s.startsAt !== undefined).sort((a, b) => (a.startsAt as number) - (b.startsAt as number));
  const flexible = live.filter((s) => s.startsAt === undefined);

  // Cheapest-insertion: place the flexible stop whose best slot is cheapest first, repeat.
  const pending = [...flexible];
  while (pending.length) {
    let best: { stop: PlanStop; seq: PlanStop[]; late: number; drive: number } | null = null;
    for (const stop of pending) {
      for (let pos = 0; pos <= seq.length; pos++) {
        const trial = [...seq.slice(0, pos), stop, ...seq.slice(pos)];
        const legs = schedule(trial, idx, m, from, now);
        const late = totalLate(legs);
        const drive = totalDrive(legs);
        if (!best || late < best.late || (late === best.late && drive < best.drive)) best = { stop, seq: trial, late, drive };
      }
    }
    if (!best) break;
    seq = best.seq;
    pending.splice(pending.indexOf(best.stop), 1);
  }
  return { order: seq.map((s) => s.id), legs: schedule(seq, idx, m, from, now) };
}
