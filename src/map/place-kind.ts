/** Kinds of place that get their own map icon. Anything else keeps the plain stat-coloured dot. */
export type PlaceKind = 'bar' | 'food' | 'barber' | 'car' | 'shopping' | 'bank' | 'home';

/**
 * Checked in order, first match wins, so the more specific kinds come first
 * (a "car wash" is a car place, not a "wash"; a "wine bar" is a bar, not food).
 */
const RULES: [PlaceKind, RegExp][] = [
  ['car', /\b(car ?wash|auto ?(repair|body|shop|service|parts|detail\w*|care)|autozone|o'?reilly auto|jiffy lube|valvoline|midas|pep boys|firestone|goodyear|discount tire|les schwab|meineke|oil change|tire|tires|mechanic|body shop|collision|detailing|smog|car dealer\w*|dealership|transmission|brake)\b/i],
  ['bank', /\b(bank|atm|credit union|chase|wells fargo|bank of america|citibank|capital one|pnc|us bank|td bank|truist|fifth third|navy federal)\b/i],
  ['barber', /\b(barber\w*|salon|hair ?cut|haircut|hair|nails?|spa|blowout|beauty|great clips|supercuts|sport clips|fantastic sams|lash|brows?|wax\w*)\b/i],
  ['bar', /\b(bar|pub|tavern|brewery|brewpub|taproom|lounge|saloon|speakeasy|winery|wine bar|cocktails?|drinks|happy hour|beer garden|night ?club)\b/i],
  [
    'food',
    /\b(restaurant|grill|steak ?house|steakhouse|diner|cafe|café|coffee|starbucks|dunkin|bistro|kitchen|eatery|pizz\w*|burger\w*|taco\w*|taqueria|sushi|ramen|bbq|barbecue|bakery|deli|brunch|lunch|dinner|breakfast|chipotle|mcdonald'?s|chick-fil-a|wendy'?s|subway|panera|wingstop|buffet|noodle\w*|thai|pho|cantina|trattoria|ristorante|smokehouse|chophouse|cuisine)\b/i,
  ],
  [
    'shopping',
    /\b(store|shop|shopping|mall|outlet|market|supermarket|grocery|groceries|boutique|target|walmart|costco|sam'?s club|kroger|publix|whole foods|trader joe'?s|aldi|safeway|h-?e-?b|best buy|home depot|lowe'?s|ikea|macy'?s|nordstrom|tj ?maxx|marshalls|ross|kohl'?s|cvs|walgreens|apple store|nike|pharmacy)\b/i,
  ],
];

/** Picks the icon for a calendar event or hustle from its title and location text. */
export function placeKind(title: string, location: string): PlaceKind | undefined {
  // The location says what the place is; the title only helps when the location is a bare address.
  for (const text of [location, title]) {
    for (const [kind, re] of RULES) if (re.test(text)) return kind;
  }
  return undefined;
}

/** True when an item's location is the player's own home address. */
export function isHome(location: string, homeAddress: string | undefined): boolean {
  if (!homeAddress) return false;
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const a = norm(location);
  const b = norm(homeAddress);
  return !!a && !!b && (a === b || a.startsWith(b) || b.startsWith(a));
}
