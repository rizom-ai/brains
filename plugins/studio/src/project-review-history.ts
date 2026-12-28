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
interface Section {
  requirement: string;
  state: "gap" | "conflict" | "supported";
  draft: string;
}
interface History {
  changes: ReviewChanges | null;
  change: (key: string) => "updated" | "newly visible" | undefined;
  revise: (opportunity: string) => Section[];
  save: (draft?: { opportunity: string; sections: Section[] }) => Promise<void>;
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
  const { token, data } = await vault.read(key, state);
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
  return {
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
            "The draft expired, belongs to another conversation, or its sources changed. Review the current project before drafting again.",
        });
      return current.sections;
    },
    async save(draft): Promise<void> {
      const next = {
        project,
        time: now,
        versions,
        draft: draft ? { ...draft, thread, time: now } : current,
      };
      const entries = [
        next,
        ...recent.filter((row) => row.project !== project),
      ].slice(0, 5);
      if (!(await vault.replace(key, token, state.parse(entries))))
        throw new SdkError("invalid_input", {
          publicMessage:
            "A newer project review finished first. Check it before continuing.",
        });
    },
  };
}
