import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { ImageDetails } from "./api";

export type ImagePanel =
  | { kind: "loading" }
  /** An image not yet stored, or not readable here, has nothing to edit. */
  | { kind: "unavailable" }
  | {
      kind: "ready";
      details: ImageDetails;
      status?: { tone: "good" | "error"; text: string };
    }
  | { kind: "saving"; details: ImageDetails }
  /** A save its readers would see waits for this acknowledgement. */
  | {
      kind: "reviewing";
      details: ImageDetails;
      text: string;
      acknowledgement: string;
    }
  | { kind: "confirming-delete"; details: ImageDetails }
  | { kind: "deleting"; details: ImageDetails };

/** One image's details: one thing is done to them at a time. */
export const imagePanelMachine: StateMachine<
  ImagePanel["kind"],
  "load" | "missing" | "save" | "review" | "askDelete" | "delete" | "rest"
> = defineStateMachine({
  name: "image details",
  initial: ["loading"],
  states: [
    "loading",
    "unavailable",
    "ready",
    "saving",
    "reviewing",
    "confirming-delete",
    "deleting",
  ],
  steps: {
    load: { from: ["loading"], to: "ready" },
    missing: { from: ["loading"], to: "unavailable" },
    save: { from: ["ready", "reviewing"], to: "saving" },
    review: { from: ["saving"], to: "reviewing" },
    askDelete: { from: ["ready"], to: "confirming-delete" },
    delete: { from: ["confirming-delete"], to: "deleting" },
    /** Done, refused or put away. */
    rest: {
      from: ["saving", "reviewing", "confirming-delete", "deleting"],
      to: "ready",
    },
  },
});
