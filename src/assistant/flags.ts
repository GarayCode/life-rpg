/**
 * Personal assistant switches. Everything the assistant adds lives in src/assistant/ (plus one line on the HUD
 * and the assistant-chat Edge Function), so it can be turned off here or removed by reverting its commits.
 */
export const ASSISTANT = {
  /** Morning briefing and evening debrief card on the HUD. */
  briefing: true,
  /** "Plan my day": fits untimed missions into the open gaps between appointments. */
  scheduling: true,
  /** Location reminders: a nudge when you're near a mission's place (web, while the app is open). */
  nearby: true,
  /** Ask the assistant: chat that adds, reschedules or breaks down missions (Claude, via Supabase). */
  chat: true,
};

export const assistantOn = () => Object.values(ASSISTANT).some(Boolean);
