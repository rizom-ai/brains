import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

export type GraduationStage =
  | "prerelease"
  | "exit"
  | "versioned"
  | "site-published"
  | "core-partly-published"
  | "finished"
  | "abandoned";

export type GraduationStep =
  | "exit"
  | "version"
  | "publish-site"
  | "publish-part-of-core"
  | "publish-core"
  | "abandon"
  | "open-prerelease";

/**
 * A stable graduation: the alphas of every package become one stable release.
 * Nothing stores its stage. It is read from main and npm (`graduationStage`),
 * so a run that stopped anywhere is picked up where the graduation is.
 */
export const graduationMachine: StateMachine<GraduationStage, GraduationStep> =
  defineStateMachine({
    name: "stable graduation",
    initial: ["prerelease"],
    states: [
      "prerelease",
      "exit",
      "versioned",
      "site-published",
      "core-partly-published",
      "finished",
      "abandoned",
    ],
    steps: {
      /** A reviewed commit sets pre.json to exit and nominates the alphas. */
      exit: { from: ["prerelease"], to: "exit" },
      /** Core Release versions every package in one commit and pushes it. */
      version: { from: ["exit"], to: "versioned" },
      /** The last site and theme package of the version commit is on npm. */
      "publish-site": { from: ["versioned"], to: "site-published" },
      "publish-part-of-core": {
        from: ["site-published"],
        to: "core-partly-published",
      },
      /** The last core package of the version commit is on npm. */
      "publish-core": {
        from: ["site-published", "core-partly-published"],
        to: "finished",
      },
      /** A reviewed commit says the version commit will not be published. */
      abandon: {
        from: ["versioned", "site-published", "core-partly-published"],
        to: "abandoned",
      },
      /** A reviewed commit brings pre.json back: alphas run again. */
      "open-prerelease": {
        from: [
          "versioned",
          "site-published",
          "core-partly-published",
          "finished",
          "abandoned",
        ],
        to: "prerelease",
      },
    },
  });

/** The stages in which Core Release goes back to the version commit. */
export const UNFINISHED_GRADUATION: readonly GraduationStage[] =
  graduationMachine.steps.abandon.from;

/** How many of a lane's packages npm has at the version commit's versions. */
export type LaneOnNpm = "none" | "part" | "all";

export interface GraduationFacts {
  /** The mode in `.changeset/pre.json`; undefined when main has no such file. */
  preMode: string | undefined;
  /** The mode it had when the last commit to remove it did so. */
  removedMode?: string | undefined;
  /** What npm has of the version commit; left out when npm was not asked. */
  onNpm?: { site: LaneOnNpm; core: LaneOnNpm };
  /** Whether main records that the version commit is given up. */
  abandoned?: boolean;
}

/**
 * The stage these facts put a graduation in, or undefined on a stable line
 * that no prerelease exit led to. A version commit npm was not asked about is
 * `versioned`.
 */
export function graduationStage(
  facts: GraduationFacts,
): GraduationStage | undefined {
  const { preMode, removedMode, onNpm, abandoned = false } = facts;
  if (preMode === "pre") return "prerelease";
  if (preMode === "exit") return "exit";
  if (preMode !== undefined)
    throw new Error(`Unknown prerelease mode: ${preMode}`);
  if (removedMode !== "exit") return undefined;
  if (onNpm?.core === "all") return "finished";
  if (abandoned) return "abandoned";
  if (onNpm?.core === "part") return "core-partly-published";
  return onNpm?.site === "all" ? "site-published" : "versioned";
}
