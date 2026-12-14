/**
 * What the editor says while a drawing or an outline is on its way, and the
 * drawings it remembers across a reload. Plain script, run by the page and
 * evaluated by the tests as the page runs it.
 *
 * A visitor's job waits for one of its type's slots, then runs: the page
 * says how many wait ahead, then counts the time. It keeps asking while the
 * job is alive; the queue fails a job that hangs, so the page hears of it.
 * Past `WAIT_LIMIT_MS` it stops asking, for a server that stopped answering.
 */
export const WAIT_LOGIC = `
const WAIT_LIMIT_MS = 30 * 60 * 1000;
const PENDING_DRAWINGS = "paperstage-drawings-coming";
const clockOf = (ms) => {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
};
const waitSay = (answer, doing, since, now, about = "about a minute") => {
  if (answer.status === "waiting") {
    const ahead = typeof answer.ahead === "number" ? answer.ahead : 0;
    return ahead > 0
      ? "Waiting for a turn: " + ahead + " ahead of yours; several are done at once."
      : "Waiting for a turn: yours is next.";
  }
  return doing + "… " + clockOf(now - since) + ". This takes " + about + ".";
};
// One drawing on its way says how it stands; several say how many of each.
const comingSay = (states, now) => {
  if (states.length === 0) return "";
  if (states.length === 1) return waitSay(states[0], "Drawing", states[0].since, now);
  const running = states.filter((state) => state.status !== "waiting").length;
  const waiting = states.length - running;
  const parts = [
    ...(running > 0 ? [running + " drawing"] : []),
    ...(waiting > 0 ? [waiting + " waiting for a turn"] : []),
  ];
  return states.length + " on their way: " + parts.join(", ") + ".";
};
const stillComing = (stored, now) =>
  Array.isArray(stored)
    ? stored.filter(
        (item) =>
          item !== null &&
          typeof item === "object" &&
          typeof item.id === "string" &&
          typeof item.alt === "string" &&
          typeof item.at === "number" &&
          (item.depth === undefined || typeof item.depth === "string") &&
          now - item.at <= WAIT_LIMIT_MS,
      )
    : [];
`;
