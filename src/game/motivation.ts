/** Daily two-part line under TODAY'S MISSIONS: a short lead (white), then a harder push (pink). */
export type Motivation = { lead: string; push: string };

export const MOTIVATIONS: Motivation[] = [
  { lead: 'Your goals.', push: 'Finish before going to bed.' },
  { lead: 'New day, new run.', push: 'Clear the board before midnight.' },
  { lead: 'The city is waiting.', push: 'Go get what is yours.' },
  { lead: 'Small wins stack.', push: 'Stack one right now.' },
  { lead: 'Nobody is coming to do it.', push: 'So you do it.' },
  { lead: 'Keep your streak alive.', push: 'No skipped missions today.' },
  { lead: 'Your rep is on the line.', push: 'Show up and deliver.' },
  { lead: 'Heat cools when you move.', push: 'Start the first mission now.' },
  { lead: 'One mission at a time.', push: 'Finish this one before the next.' },
  { lead: 'You set the plan.', push: 'Now run it.' },
  { lead: 'Future you is watching.', push: 'Make them proud tonight.' },
  { lead: 'Rest is earned.', push: 'Earn it first.' },
  { lead: 'Every boss started at level one.', push: 'Level up today.' },
  { lead: 'The hustle is quiet.', push: 'Let the results be loud.' },
  { lead: 'Discipline beats mood.', push: 'Do it anyway.' },
  { lead: 'Today counts.', push: 'Make every hour pay.' },
  { lead: 'Momentum is a choice.', push: 'Choose it before noon.' },
  { lead: 'You already know what to do.', push: 'Stop waiting and do it.' },
  { lead: 'Protect your energy.', push: 'Spend it on the missions that matter.' },
  { lead: 'Be the main character.', push: 'Write a good chapter today.' },
  { lead: 'XP does not grind itself.', push: 'Get to work.' },
  { lead: 'Your crew notices.', push: 'Lead by finishing.' },
  { lead: 'Focus is a superpower.', push: 'Phone down, missions up.' },
  { lead: 'Progress over perfect.', push: 'Ship it today.' },
  { lead: 'Hard now, easy later.', push: 'Take the hard path first.' },
  { lead: 'Stay out of the red.', push: 'Guard your money today.' },
  { lead: 'Your body is your ride.', push: 'Keep it running strong.' },
  { lead: 'Learn something new.', push: 'Get sharper before sundown.' },
  { lead: 'The board resets at midnight.', push: 'Leave nothing on it.' },
  { lead: 'Talk is cheap.', push: 'Let your missions do the talking.' },
  { lead: 'You beat yesterday once.', push: 'Do it again.' },
  { lead: 'Big goals, daily moves.', push: 'Make your move.' },
  { lead: 'Comfort is a trap.', push: 'Get out of it today.' },
  { lead: 'Keep your word to yourself.', push: 'Finish what you started.' },
  { lead: 'The grind is the game.', push: 'Play to win.' },
  { lead: 'Clear head, full board.', push: 'Knock them out one by one.' },
  { lead: 'You are building something.', push: 'Lay another brick today.' },
  { lead: 'Excuses cost XP.', push: 'Do not pay that price.' },
  { lead: 'Own the morning.', push: 'Own the whole day.' },
  { lead: 'Respect is earned daily.', push: 'Go earn it.' },
];

/**
 * 'refresh': a random line each time the app loads (current setting).
 * 'daily': one line per day, the same all day. Flip this to switch back.
 */
export const MOTIVATION_MODE: 'refresh' | 'daily' = 'refresh';

/** Picked once per page load, so re-renders keep the same line. */
const PAGE_PICK = Math.floor(Math.random() * MOTIVATIONS.length);

/** Today's line under the current MOTIVATION_MODE. */
export function currentMotivation(date: string): Motivation {
  return MOTIVATION_MODE === 'daily' ? motivationFor(date) : MOTIVATIONS[PAGE_PICK];
}

/** Same line all day, a different one tomorrow; walks the whole list before repeating. */
export function motivationFor(date: string): Motivation {
  const [y, m, d] = date.split('-').map(Number);
  const day = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  return MOTIVATIONS[((day % MOTIVATIONS.length) + MOTIVATIONS.length) % MOTIVATIONS.length];
}
