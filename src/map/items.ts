import type { GameState } from '@/data/state';
import type { StatKey } from '@/hud/palette';

import { isPlace } from './geocode';

export type MapItem = {
  id: string;
  title: string;
  /** What to look up: the player's correction if there is one, else the original text. */
  location: string;
  /** The location as written in the calendar or hustle. */
  original: string;
  stat: StatKey;
  startsAt?: string;
  endsAt?: string;
  source: 'calendar' | 'hustle';
  done: boolean;
};

/** Today's hustles and appointments that name a place. */
export function mapItems(state: GameState, today: string): MapItem[] {
  return state.missions
    .filter((m) => m.acceptedOn === today && m.location && isPlace(m.location) && m.status !== 'lapsed' && m.status !== 'failed')
    .sort((a, b) => Number(!a.startsAt) - Number(!b.startsAt) || (a.startsAt ?? '').localeCompare(b.startsAt ?? ''))
    .map((m) => ({
      id: m.id,
      title: m.title,
      location: state.locationFixes?.[m.location as string] ?? (m.location as string),
      original: m.location as string,
      stat: m.stat,
      startsAt: m.startsAt,
      endsAt: m.endsAt,
      source: m.id.startsWith('cal:') ? 'calendar' : 'hustle',
      done: m.status === 'completed',
    }));
}

export function directionsUrl(location: string): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(location)}`;
}
