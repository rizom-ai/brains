import { describe, expect, test } from "bun:test";
import { z } from "@brains/utils/zod";
import { lintSnippet, readLintConfig } from "./lib/lint-config";

const restrictedImports = z.tuple([
  z.literal("error"),
  z.object({
    paths: z.array(
      z.object({
        name: z.string(),
        message: z.string(),
        allowImportNames: z.array(z.string()).optional(),
      }),
    ),
    patterns: z.array(
      z.object({ group: z.array(z.string()), message: z.string() }),
    ),
  }),
]);

const config = await readLintConfig();
const rule = config.overrides
  .map((override) => override.rules?.["no-restricted-imports"])
  .find((setting) => setting !== undefined);
const boundary = restrictedImports.parse(rule);

/** In TypeScript, bun lint reports the rule under typescript-eslint's name. */
const ruleIds = new Set([
  "no-restricted-imports",
  "@typescript-eslint/no-restricted-imports",
]);

async function violations(code: string): Promise<number> {
  const messages = await lintSnippet(
    { "no-restricted-imports": boundary },
    code,
  );
  expect(messages.filter((message) => message.fatal)).toEqual([]);
  return messages.filter(
    (message) => message.ruleId !== null && ruleIds.has(message.ruleId),
  ).length;
}

describe("shell import boundary", () => {
  test("serves the entity-path codec through @brains/plugins", async () => {
    expect(
      await violations(
        'import { decodeEntityIdPath, encodeEntityIdPath } from "@brains/plugins";',
      ),
    ).toBe(0);
  });
  test.each([
    'import { decodeEntityIdPath, encodeEntityIdPath } from "@brains/entity-service";',
    'import { EntityService } from "@brains/entity-service";',
    'import { decodeEntityIdPath, EntityService } from "@brains/entity-service";',
    'import * as entities from "@brains/entity-service";',
    'import entities from "@brains/entity-service";',
    'import { decodeEntityIdPath } from "@brains/entity-service/src/entity-id-path";',
    'import { JobQueueService } from "@brains/job-queue";',
  ])("still restricts %s", async (code) => {
    expect(await violations(code)).toBeGreaterThan(0);
  });
});
