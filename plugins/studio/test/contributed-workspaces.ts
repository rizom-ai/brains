import { z } from "@brains/utils/zod";
import { STUDIO_SECTION_RENDERER } from "../src/section-pages";

const listed: z.ZodType<{ workspaces: Record<string, unknown>[] }> = z.object({
  workspaces: z.array(z.record(z.string(), z.unknown())),
});

/** The listed workspaces without the sections' own pages, which are always there. */
export function contributedWorkspaces(payload: unknown): {
  workspaces: Record<string, unknown>[];
} {
  return {
    workspaces: listed
      .parse(payload)
      .workspaces.filter(
        ({ rendererName }) => rendererName !== STUDIO_SECTION_RENDERER,
      ),
  };
}
