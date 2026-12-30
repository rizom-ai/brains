import { machineSource } from "@brains/utils/state-machine";
import { jobWaitMachine } from "./waiting-machine";

/**
 * How the editor asks for a drawing or an outline, follows it on its way,
 * what it says meanwhile, and the drawings it remembers across a reload. Plain script, run
 * by the page and evaluated by the tests as the page runs it.
 *
 * A visitor's job waits for one of its type's slots, then runs: the page
 * says how many wait ahead, then counts the time. It keeps asking while the
 * job is alive; the queue fails a job that hangs, so the page hears of it.
 * Past `WAIT_LIMIT_MS` it stops asking, for a server that stopped answering.
 */
export const WAIT_LOGIC: string = `
const WAIT_LIMIT_MS = 30 * 60 * 1000;
const WAIT_EVERY_MS = 3000;
const JOB_WAIT = ${machineSource(jobWaitMachine)};
// The server's word on a job, or null for an answer that is none: a proxy's
// page, a busy server's refusal, a lost connection.
const JOB_STEPS = {
  waiting: "queue",
  drawing: "run", writing: "run", tidying: "run",
  drawn: "finish", written: "finish", tidied: "finish",
  failed: "fail",
};
const readJob = (response) =>
  response.json().then(
    (answer) => (response.ok ? answer : response.status === 404 && answer?.error === "not-found" ? { status: "failed" } : null),
    () => null,
  );
// Asks for a paid job, under a name of its own that it keeps until an answer
// takes it: made again because the answer was lost, it is the same ask, and
// the server makes one. What was taken gives its id; what was not, why.
const openAsks = new Map();
const askJob = (address, body) => {
  const key = address + JSON.stringify(body);
  const ask = openAsks.get(key) ?? [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  openAsks.set(key, ask);
  return fetch(address, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, ask }),
  }).then((response) =>
    response.json().then((answer) => {
      if (response.ok) openAsks.delete(key);
      return { ok: response.ok, answer };
    }),
  );
};
// Asks after a job every few seconds, telling each word of the server's
// while it waits or runs with the time it began to run, until it is done,
// with the last answer, or failed, or the time is up.
const followJob = (address, since, tell = () => {}, state = "asked", begun = undefined) =>
  new Promise((resolve) => setTimeout(resolve, WAIT_EVERY_MS))
    .then(() => fetch(address, { cache: "no-store" }))
    .then(readJob, () => null)
    .then((answer) => {
      const step = Object.hasOwn(JOB_STEPS, answer?.status ?? "") ? JOB_STEPS[answer.status] : null;
      const next = step === null ? state : JOB_WAIT.next(state, step);
      if (next === "done") return { state: next, answer };
      if (next === "failed") return { state: next };
      if (Date.now() - since > WAIT_LIMIT_MS) return { state: JOB_WAIT.next(next, "giveUp") };
      const running = next === "running" ? (begun ?? Date.now()) : begun;
      if (step !== null) tell(answer, running);
      return followJob(address, since, tell, next, running);
    });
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
