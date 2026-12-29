import { SdkError } from "@brains/contracts";
import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import type { RoomVault } from "./room-vault";

const day = 86400000;
const state = z
  .array(
    z.strictObject({
      project: z.string(),
      time: z.number(),
      versions: z.record(z.string(), z.string()),
      assessment: z
        .strictObject({
          target: z.string(),
          thread: z.string(),
          time: z.number(),
          states: z
            .array(
              z.strictObject({
                key: z.string(),
                state: z.enum(["gap", "supported", "conflict"]),
                fingerprint: z.string().optional(),
              }),
            )
            .max(30),
        })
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
  dependencies?: string[];
  requirement: string;
  state: "gap" | "conflict" | "supported";
  /** What the records support, or nothing. */
  draft: string;
  /** What is still missing, or nothing. */
  note: string;
}
export interface Transition {
  evidenceChanged?: boolean | undefined;
  requirement: string;
  from: string;
  to: string;
}
interface History {
  transitions: (target: string, sections: Section[]) => Transition[] | null;
  changes: ReviewChanges | null;
  change: (key: string) => "updated" | "newly visible" | undefined;
  revise: (opportunity: string) => Section[];
  /** Whether it was kept: not when another review finished first. */
  save: (
    draft?: {
      opportunity: string;
      sections: Section[];
    },
    assessment?: { target: string; sections: Section[] },
  ) => Promise<boolean>;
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
  const last =
    prior?.assessment && prior.assessment.time > now - day
      ? prior.assessment
      : undefined;
  const fingerprint = (keys?: string[]): string | undefined =>
    keys?.length
      ? sha256Hex(JSON.stringify([...keys].sort().map((k) => [k, versions[k]])))
      : undefined;
  return {
    transitions(target, sections): Transition[] | null {
      if (last?.thread !== thread || last.target !== target) return null;
      return sections.flatMap(({ requirement, state, dependencies }) => {
        const key = sha256Hex(requirement);
        const old = last.states.filter((item) => item.key === key);
        const from = old.length === 1 ? old[0]?.state : undefined;
        const changed = old[0]?.fingerprint !== fingerprint(dependencies);
        return from && (from !== state || changed)
          ? [
              {
                requirement,
                from,
                to: state,
                ...(changed && { evidenceChanged: true }),
              },
            ]
          : [];
      });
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
    async save(draft, assessment): Promise<boolean> {
      const next = {
        project,
        time: now,
        versions,
        assessment: assessment
          ? {
              thread,
              time: now,
              target: assessment.target,
              states: assessment.sections.map(
                ({ requirement, state, dependencies }) => ({
                  fingerprint: fingerprint(dependencies),
                  key: sha256Hex(requirement),
                  state,
                }),
              ),
            }
          : last,
        draft: draft ? { ...draft, thread, time: now } : current,
      };
      const put = async (
        at: string | null,
        rows: typeof recent,
      ): Promise<boolean> =>
        (await vault.replace(
          key,
          at,
          state.parse(
            [next, ...rows.filter((row) => row.project !== project)].slice(
              0,
              5,
            ),
          ),
        )) !== null;
      // Without a draft, what another review left just now is as good.
      const again = async (tries: number): Promise<boolean> => {
        if (!draft || !tries) return false;
        const newer = await vault.readOpen(key, state);
        if (
          JSON.stringify(newer.data?.find((row) => row.project === project)) !==
          JSON.stringify(prior)
        )
          return false;
        return (
          (await put(newer.token, newer.data ?? [])) || (await again(tries - 1))
        );
      };
      return (await put(token, recent)) || (await again(3));
    },
  };
}
