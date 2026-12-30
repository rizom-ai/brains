import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

/** What the brain proposes to start with. */
export interface ProjectProposal {
  goal: string;
  cards: string[];
}

export type OpportunityStart =
  /** Nothing proposed yet, or it could not be. */
  | { kind: "unprepared"; failure?: string }
  | { kind: "preparing" }
  | { kind: "proposed"; proposal: ProjectProposal }
  | { kind: "starting"; proposal: ProjectProposal }
  /** Started, or perhaps started: it is not asked for a second time. */
  | { kind: "attempted"; proposal: ProjectProposal; failure?: string };

/** One opportunity, from the proposal to the project started from it. */
export const opportunityStartMachine: StateMachine<
  OpportunityStart["kind"],
  "prepare" | "propose" | "giveUp" | "start" | "end"
> = defineStateMachine({
  name: "opportunity start",
  initial: ["unprepared"],
  states: ["unprepared", "preparing", "proposed", "starting", "attempted"],
  steps: {
    prepare: { from: ["unprepared"], to: "preparing" },
    propose: { from: ["preparing"], to: "proposed" },
    giveUp: { from: ["preparing"], to: "unprepared" },
    start: { from: ["proposed"], to: "starting" },
    end: { from: ["starting"], to: "attempted" },
  },
});
