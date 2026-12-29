import { SdkError } from "@brains/contracts";
import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import type { RoomVault } from "./room-vault";

const day = 86400000;
/** Of one project: a conversation each, or an opportunity each. */
const MOST_CHECKS = 8;
const state = z
  .array(
    z.strictObject({
      project: z.string(),
      time: z.number(),
      versions: z.record(z.string(), z.string()),
      /** The last check of each target in each conversation, newest first. */
      assessments: z
        .strictObject({
          target: z.string(),
          thread: z.string(),
          time: z.number(),
          /** Every record there was then, in the version it had. */
          records: z.array(z.string()),
          states: z
            .array(
              z.strictObject({
                key: z.string(),
                state: z.enum(["gap", "supported", "conflict"]),
                /** The records it was judged from, as in `records`. */
                cited: z.array(z.string()),
              }),
            )
            .max(30),
        })
        .array()
        .max(MOST_CHECKS)
        .optional(),
      draft: z
        .strictObject({
          thread: z.string(),
          opportunity: z.string(),
          time: z.number(),
          sections: z
            .array(
              z.strictObject({
                requirement: z.string().max(800),
                state: z.enum(["gap", "conflict", "supported"]),
                draft: z.string().max(4000),
                note: z.string().max(1200),
              }),
            )
            .max(30),
        })
        .optional(),
    }),
  )
  .max(5);
export interface ReviewChanges {
  updated: number;
  newlyVisible: number;
  noLongerVisible: number;
}
/** One requirement of an application, as it was drafted and checked. */
export interface Section {
  /** The records it was judged from. */
  dependencies?: string[];
  requirement: string;
  state: "gap" | "conflict" | "supported";
  /** What the records support, or nothing. */
  draft: string;
  /** What is still missing, or nothing. */
  note: string;
}
export interface Transition {
  requirement: string;
  from: string;
  to: string;
}
export interface Comparison {
  /** A record it was judged from is new, changed or gone. */
  transitions: Transition[];
  /** Judged otherwise from the same records: a reading, not news. */
  rejudged: Transition[];
}
interface Target {
  /** What was assessed, by its evidence key. */
  key: string;
  sections: Section[];
}
interface Draft {
  opportunity: string;
  sections: Section[];
}
interface History {
  /** Null without an earlier assessment of it in this conversation. */
  compare: (assessed: Target) => Comparison | null;
  /** The states given last time, while what asks for them is unchanged. */
  previously: (target: string) => Section["state"][] | undefined;
  changes: ReviewChanges | null;
  change: (key: string) => "updated" | "newly visible" | undefined;
  revise: (opportunity: string) => Section[];
  /** Whether it was kept. A plain answer is not when another review finished
   * first, and a reworded draft not when that one changed the draft. */
  save: (kept?: {
    draft?: (Draft & { reworded?: boolean }) | undefined;
    assessment?: Target | undefined;
  }) => Promise<boolean>;
}
/** One encrypted, expiring comparison per project. Old titles, excerpts and chat messages never enter the baseline. */
export async function reviewHistory(
  vault: RoomVault,
  identity: {
    userId: string;
    personId: string;
    project: string;
    conversationId: string;
  },
  versions: Record<string, string>,
  now: number,
): Promise<History> {
  const key =
    "reviews:" +
    sha256Hex(JSON.stringify([identity.personId, identity.userId]));
  const project = sha256Hex(identity.project);
  const thread = sha256Hex(identity.conversationId);
  const { token, data } = await vault.readOpen(key, state);
  const recent = (data ?? []).filter((row) => row.time > now - day);
  const prior = recent.find((row) => row.project === project);
  const changes = prior
    ? { updated: 0, newlyVisible: 0, noLongerVisible: 0 }
    : null;
  if (prior && changes) {
    for (const [id, version] of Object.entries(versions)) {
      if (!Object.hasOwn(prior.versions, id)) changes.newlyVisible++;
      else if (prior.versions[id] !== version) changes.updated++;
    }
    changes.noLongerVisible = Object.keys(prior.versions).filter(
      (id) => !Object.hasOwn(versions, id),
    ).length;
  }
  const current =
    changes &&
    !changes.updated &&
    !changes.newlyVisible &&
    !changes.noLongerVisible &&
    prior?.draft &&
    prior.draft.time > now - day
      ? prior.draft
      : undefined;
  /** One record in one version, short enough to keep two thousand of. */
  const record = (id: string): string =>
    sha256Hex(JSON.stringify([id, versions[id]])).slice(0, 16);
  const records = new Set(Object.keys(versions).map(record));
  type Assessed = NonNullable<(typeof recent)[number]["assessments"]>;
  const earlier = (target: string): Assessed[number] | undefined =>
    prior?.assessments?.find(
      (then) =>
        then.time > now - day &&
        then.thread === thread &&
        then.target === target,
    );
  return {
    compare({ key: target, sections }): Comparison | null {
      const then = earlier(target);
      if (!then) return null;
      const known = new Set(then.records);
      const compared = sections.flatMap(
        ({ requirement, state: to, dependencies = [] }) => {
          const key = sha256Hex(requirement);
          const [old, ...same] = then.states.filter((item) => item.key === key);
          if (!old || same.length > 0) return [];
          // Not which records were quoted this time, but what became of them.
          const isNews =
            old.cited.some((cited) => !records.has(cited)) ||
            dependencies.some((id) => !known.has(record(id)));
          return [{ isNews, requirement, from: old.state, to }];
        },
      );
      const told = (news: boolean): Transition[] =>
        compared
          .filter(({ isNews, from, to }) =>
            news ? isNews : !isNews && from !== to,
          )
          .map(({ requirement, from, to }) => ({ requirement, from, to }));
      return { transitions: told(true), rejudged: told(false) };
    },
    previously(target): Section["state"][] | undefined {
      const then = earlier(target);
      return then?.records.includes(record(target))
        ? then.states.map((item) => item.state)
        : undefined;
    },
    changes,
    change(id): "updated" | "newly visible" | undefined {
      if (!prior) return undefined;
      if (!Object.hasOwn(prior.versions, id)) return "newly visible";
      return versions[id] !== prior.versions[id] ? "updated" : undefined;
    },
    revise(opportunity): Section[] {
      if (current?.thread !== thread || current.opportunity !== opportunity)
        throw new SdkError("invalid_input", {
          publicMessage:
            "There is no current draft of this application in this conversation: a draft is kept for a day, and no longer once the project's records change. Ask for a new draft.",
        });
      return current.sections;
    },
    async save({ draft, assessment } = {}): Promise<boolean> {
      const own = {
        project,
        time: now,
        versions,
        ...(draft && {
          draft: {
            opportunity: draft.opportunity,
            sections: draft.sections.map(
              ({ requirement, state, draft: text, note }) => ({
                requirement,
                state,
                draft: text,
                note,
              }),
            ),
            thread,
            time: now,
          },
        }),
      };
      const assessed: Assessed = assessment
        ? [
            {
              thread,
              time: now,
              target: assessment.key,
              records: [...records],
              states: assessment.sections.map(
                ({ requirement, state, dependencies = [] }) => ({
                  key: sha256Hex(requirement),
                  state,
                  cited: dependencies.map(record),
                }),
              ),
            },
          ]
        : [];
      const beside = (left: Assessed = []): Assessed =>
        [
          ...assessed,
          ...left.filter(
            (then) =>
              then.time > now - day &&
              !(then.thread === thread && then.target === assessment?.key),
          ),
        ].slice(0, MOST_CHECKS);
      const put = async (
        at: string | null,
        rows: typeof recent,
        left: Pick<(typeof recent)[number], "assessments" | "draft">,
      ): Promise<boolean> =>
        (await vault.replace(
          key,
          at,
          state.parse(
            [
              { ...left, ...own, assessments: beside(left.assessments) },
              ...rows.filter((row) => row.project !== project),
            ].slice(0, 5),
          ),
        )) !== null;
      // Of a plain answer nothing need be kept: what another review left just
      // now is as good. A draft or an assessment goes beside what it left.
      const again = async (tries: number): Promise<boolean> => {
        if ((!draft && !assessment) || !tries) return false;
        const newer = await vault.readOpen(key, state);
        const rows = newer.data ?? [];
        const theirs = rows.find((row) => row.project === project);
        if (
          draft?.reworded &&
          JSON.stringify(theirs?.draft) !== JSON.stringify(prior?.draft)
        )
          return false;
        // Their draft holds for the records as they were in their review.
        const holds =
          JSON.stringify(theirs?.versions) === JSON.stringify(versions);
        return (
          (await put(newer.token, rows, {
            assessments: theirs?.assessments,
            ...(holds && { draft: theirs?.draft }),
          })) || (await again(tries - 1))
        );
      };
      return (
        (await put(token, recent, {
          assessments: prior?.assessments,
          draft: current,
        })) || (await again(5))
      );
    },
  };
}
