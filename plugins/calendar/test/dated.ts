import {
  defineEntity,
  defineEntityPackage,
  instantiatePluginPackageDefinition,
} from "@brains/plugins";
import { generateMarkdown } from "@brains/utils/markdown-frontmatter";
import { z } from "@brains/utils/zod";
import type { CalendarBrain } from "./brain";

/** A type the calendar has never heard of, with a date for each of its states. */
const permit = defineEntity({
  type: "permit",
  purpose: "A permit someone asks for and that later runs out.",
  metadata: z.object({
    title: z.string(),
    status: z.enum(["asked", "granted", "withdrawn"]),
    answerBy: z.string().optional(),
    expires: z.string().optional(),
  }),
  config: {
    dates: [
      { field: "answerBy", label: "Answer", statuses: ["asked"] },
      { field: "expires", label: "Runs out", statuses: ["granted"] },
    ],
  },
});

/** A type with a date in its fields that it declares to no one. */
const memo = defineEntity({
  type: "memo",
  purpose: "A memo.",
  metadata: z.object({ title: z.string(), sent: z.string().optional() }),
});

export interface Permit {
  readonly status?: "asked" | "granted" | "withdrawn";
  readonly answerBy?: string;
  readonly expires?: string;
  readonly visibility?: "restricted" | "shared" | "public";
}

/** Installs both types, and keeps permits and memos in them. */
export async function withPermits(brain: CalendarBrain): Promise<{
  permit(title: string, fields: Permit): void;
  memo(title: string, sent: string): void;
}> {
  for (const plugin of instantiatePluginPackageDefinition(
    defineEntityPackage({ id: "permits", entities: [permit, memo] }),
    {},
    { name: "@fixture/permits", version: "0.1.0" },
  )) {
    await brain.harness.installPlugin(plugin);
  }
  const keep = (
    entityType: string,
    metadata: { title: string } & Record<string, string>,
    visibility: NonNullable<Permit["visibility"]>,
  ): void =>
    brain.harness.addEntities([
      {
        id: metadata.title.toLowerCase().replaceAll(" ", "-"),
        entityType,
        content: generateMarkdown(metadata, ""),
        metadata,
        visibility,
      },
    ]);
  return {
    permit: (title, { visibility = "shared", status = "asked", ...dates }) =>
      keep("permit", { title, status, ...dates }, visibility),
    memo: (title, sent) => keep("memo", { title, sent }, "shared"),
  };
}
