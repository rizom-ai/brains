import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** The collection of delegated Discord bots, as this process holds it. */
export type DiscordConnectionState = "stopped" | "running" | "failed";

export const discordConnectionMachine: StateMachine<
  DiscordConnectionState,
  "start" | "fail" | "stop"
> = defineStateMachine({
  name: "Discord connection",
  initial: ["stopped"],
  states: ["stopped", "running", "failed"],
  steps: {
    start: { from: ["stopped"], to: "running" },
    /** Its saved bots cannot be read, or one of them did not stop cleanly. */
    fail: { from: ["running"], to: "failed" },
    stop: { from: ["running", "failed"], to: "stopped" },
  },
});

/**
 * One bot, as its owner left it. Whether a bot that is on has started yet is
 * its RetryingStart's to say. Repeating a pause or a resume changes nothing.
 */
export const discordBotMachine: StateMachine<
  "on" | "paused" | "removed",
  "pause" | "resume" | "disconnect"
> = defineStateMachine({
  name: "Discord bot",
  initial: ["on"],
  states: ["on", "paused", "removed"],
  steps: {
    pause: { from: ["on", "paused"], to: "paused" },
    resume: { from: ["on", "paused"], to: "on" },
    disconnect: { from: ["on", "paused"], to: "removed" },
  },
});
