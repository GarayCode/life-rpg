import { describe, expect, it } from 'vitest';

import { googleMapsRoute } from '../routes';
import { planDay, type Matrix } from '../route-plan';

const T = (h: number, m = 0) => Date.UTC(2026, 11, 7, h, m);
const NOW = T(15);

// Points: 0 = start (home), 1 = dentist, 2 = dinner, 3 = grocery. Drive minutes, symmetric.
const mins = [
  [0, 20, 30, 10],
  [20, 0, 15, 12],
  [30, 15, 0, 25],
  [10, 12, 25, 0],
];
const M: Matrix = { seconds: mins.map((r) => r.map((x) => x * 60)), meters: mins.map((r) => r.map((x) => x * 1000)) };

describe('planDay', () => {
  it('keeps appointments in time order with just-in-time leave-by times', () => {
    const p = planDay(
      [
        { id: 'dinner', startsAt: T(18), endsAt: T(20) },
        { id: 'dentist', startsAt: T(16), endsAt: T(17) },
      ],
      { seconds: M.seconds.slice(0, 3).map((r) => r.slice(0, 3)), meters: M.meters.slice(0, 3).map((r) => r.slice(0, 3)) },
      true,
      NOW,
    );
    expect(p.order).toEqual(['dentist', 'dinner']);
    expect(p.legs.map((l) => l.lateBySec)).toEqual([0, 0]);
  });

  it('slots a flexible stop into the cheapest gap that keeps you on time', () => {
    const p = planDay(
      [
        { id: 'dentist', startsAt: T(16), endsAt: T(17) },
        { id: 'dinner', startsAt: T(18), endsAt: T(20) },
        { id: 'grocery' },
      ],
      M,
      true,
      NOW,
    );
    // home→grocery(10)→dentist(12) = 22 vs home→dentist(20)→grocery(12)→dinner(25) etc.
    expect(p.order).toEqual(['grocery', 'dentist', 'dinner']);
    expect(p.legs.every((l) => l.lateBySec === 0)).toBe(true);
    const dentist = p.legs[1];
    expect(dentist.leaveBy).toBe(T(15, 48)); // free at 15:40 after a 30-min grocery stop; leave just in time for a 12-min drive
    const dinner = p.legs[2];
    expect(dinner.leaveBy).toBe(T(17, 45)); // 15-min drive to make 18:00
  });

  it('flags when two appointments are too close to make', () => {
    const p = planDay(
      [
        { id: 'dentist', startsAt: T(16), endsAt: T(17) },
        { id: 'dinner', startsAt: T(17, 5), endsAt: T(19) },
      ],
      { seconds: M.seconds.slice(0, 3).map((r) => r.slice(0, 3)), meters: M.meters.slice(0, 3).map((r) => r.slice(0, 3)) },
      true,
      NOW,
    );
    expect(p.legs[1].lateBySec).toBe(10 * 60);
  });

  it('drops appointments that are already over and works without a start point', () => {
    const noStart: Matrix = { seconds: M.seconds.slice(1).map((r) => r.slice(1)), meters: M.meters.slice(1).map((r) => r.slice(1)) };
    const p = planDay(
      [
        { id: 'dentist', startsAt: T(13), endsAt: T(14) },
        { id: 'dinner', startsAt: T(18), endsAt: T(20) },
        { id: 'grocery' },
      ],
      noStart,
      false,
      NOW,
    );
    expect(p.order).toEqual(['grocery', 'dinner']);
    expect(p.legs[0].driveSec).toBe(0);
    expect(p.legs[1].driveSec).toBe(25 * 60);
  });
});

describe('googleMapsRoute', () => {
  it('builds a multi-stop directions link', () => {
    const url = new URL(googleMapsRoute(['A St', 'B Ave', 'C Rd'], { lat: 1, lng: 2 }));
    expect(url.searchParams.get('destination')).toBe('C Rd');
    expect(url.searchParams.get('waypoints')).toBe('A St|B Ave');
    expect(url.searchParams.get('origin')).toBe('1,2');
  });
});
