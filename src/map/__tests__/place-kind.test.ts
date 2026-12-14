import { describe, expect, it } from 'vitest';

import { isHome, placeKind } from '../place-kind';

describe('placeKind', () => {
  it.each([
    ['Wash the car', 'Mister Car Wash, 1200 Broadway, Nashville, TN', 'car'],
    ['Oil change', '500 Main St, Franklin, TN', 'car'],
    ['Brakes', "Joe's Auto Repair, 12 Elm St", 'car'],
    ['Errands', 'Target, 3000 Hillsboro Pike, Nashville, TN', 'shopping'],
    ['Pick up groceries', 'Whole Foods Market, 4021 Hillsboro Pike', 'shopping'],
    ["Sam's Club run", "Sam's Club, 100 Main St", 'shopping'],
    ['Dinner with Ross', "Joe's Steakhouse, 60 E Grand Ave, Chicago", 'food'],
    ['Drinks', 'The Patterson House, 1711 Division St', 'bar'],
    ['Happy hour', '1711 Division St, Nashville', 'bar'],
    ['Wine', 'City Winery, 609 Lafayette St', 'bar'],
    ['Haircut', '700 Old Hickory Blvd #204, Brentwood, TN', 'barber'],
    ['Appointment', 'Great Clips, 2 Main St', 'barber'],
    ['Deposit check', 'Chase Bank, 401 Church St', 'bank'],
    ['Get cash', 'ATM, 1 Broadway', 'bank'],
  ])('%s at %s is %s', (title, location, kind) => {
    expect(placeKind(title, location)).toBe(kind);
  });
  it('leaves places it does not recognise alone', () => {
    expect(placeKind('Dentist', '700 Old Hickory Blvd #204, Brentwood, TN')).toBeUndefined();
    expect(placeKind('Gym', 'Barnes & Noble Park')).toBeUndefined();
  });
  it('ignores street names', () => {
    expect(placeKind('Dentist', '1200 Market St, Philadelphia, PA')).toBeUndefined();
    expect(placeKind('Meeting', '45 Bank St, New York, NY')).toBeUndefined();
    expect(placeKind('Doctor', '300 Chase Ave, Miami, FL')).toBeUndefined();
    expect(placeKind('Therapy', '9 Mall Dr #4, Austin, TX')).toBeUndefined();
    expect(placeKind('Meeting', 'Market Street, San Francisco')).toBeUndefined();
    expect(placeKind('Lunch', 'Market Street Grill, 10 Market St')).toBe('food');
  });
});

describe('isHome', () => {
  it('matches the home address loosely', () => {
    expect(isHome('12 Elm St, Austin, TX', '12 Elm St, Austin, TX 78701')).toBe(true);
    expect(isHome('12 elm st austin tx', '12 Elm St., Austin, TX')).toBe(true);
    expect(isHome('14 Elm St, Austin, TX', '12 Elm St, Austin, TX')).toBe(false);
    expect(isHome('12 Elm St', '')).toBe(false);
  });
});
