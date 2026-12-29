import { describe, expect, test } from "bun:test";
import {
  lintSnippet,
  readLintConfig,
  type LintOverride,
} from "./lib/lint-config";

const config = await readLintConfig();

function restrictionsOf(override: LintOverride): unknown[] {
  const rule = override.rules?.["no-restricted-syntax"];
  return Array.isArray(rule) ? rule.slice(1) : [];
}

function says(entry: unknown, text: string): boolean {
  return (
    typeof entry === "object" &&
    entry !== null &&
    "message" in entry &&
    typeof entry.message === "string" &&
    entry.message.includes(text)
  );
}

function only(overrides: LintOverride[]): LintOverride {
  const [guard] = overrides;
  if (!guard || overrides.length !== 1) {
    throw new Error(
      `Expected one typed channel guard, found ${overrides.length}`,
    );
  }
  return guard;
}

const guard = only(
  config.overrides.filter((override) =>
    restrictionsOf(override).some((entry) => says(entry, "typed channel")),
  ),
);

async function violations(code: string): Promise<string[]> {
  const rule = guard.rules?.["no-restricted-syntax"];
  if (!rule) throw new Error("The guard sets no no-restricted-syntax");
  const messages = await lintSnippet({ "no-restricted-syntax": rule }, code);
  expect(messages.filter((message) => message.fatal)).toEqual([]);
  return messages
    .filter((message) => message.ruleId === "no-restricted-syntax")
    .map((message) => message.message);
}

describe("typed channel subscription guard", () => {
  test("covers entity, plugin, interface, shared and shell production source", () => {
    expect(guard.files).toEqual(
      expect.arrayContaining([
        "**/entities/*/src/**/*.ts",
        "**/plugins/*/src/**/*.ts",
        "**/interfaces/*/src/**/*.ts",
        "**/shared/*/src/**/*.ts",
        "**/shell/*/src/**/*.ts",
      ]),
    );
    expect(guard.excludeFiles).toEqual(
      expect.arrayContaining(["**/*.test.ts", "**/src/test/**"]),
    );
  });

  // An override replaces a rule's options, so a later one restricting syntax
  // in production source would switch this guard off there.
  test("is not replaced in production source by a later override", () => {
    const later = config.overrides.slice(config.overrides.indexOf(guard) + 1);
    const replacing = later.filter(
      (override) => override.rules?.["no-restricted-syntax"],
    );
    for (const override of replacing) {
      expect(override.files.every((pattern) => pattern.includes("test"))).toBe(
        true,
      );
    }
  });

  test("leaves out the message bus, and the one file allowed a full-scope read", () => {
    expect(guard.excludeFiles).toEqual(
      expect.arrayContaining([
        "**/shell/messaging-service/**",
        "**/entity-service/src/internal-scope.ts",
      ]),
    );
  });

  test.each([
    "context.messaging.subscribe<Payload>('a:b', handler);",
    "context.messaging.subscribe<Payload, { success: boolean }>(CHANNEL, handler);",
    "this.context.messaging.observe<Payload>(CHANNEL, handler);",
    "messaging.subscribeExecution<Payload>(CHANNEL, handler);",
    "context.messaging.observe<Record<string, unknown>, { recorded: boolean }>(CHANNEL, handler);",
  ])("rejects %s", async (code) => {
    expect(await violations(code)).toEqual([
      expect.stringContaining("typed channel"),
    ]);
  });

  test.each([
    "context.messaging.subscribe(publishCompletedChannel, async (payload) => ({ success: true }));",
    "context.messaging.observe(entityUpdatedChannel, handler);",
    "context.messaging.subscribeExecution(CHANNEL, handler);",
    "context.messaging.request<Contract>(contract, {});",
    "store.subscribe<State>(listener);",
    "observer.observe<Element>(node);",
  ])("allows %s", async (code) => {
    expect(await violations(code)).toEqual([]);
  });

  test("keeps the restrictions the overrides before it carry", async () => {
    expect(await violations("Bun.spawnSync(['ls']);")).toHaveLength(1);
    expect(
      await violations("read({ visibilityScope: 'restricted' });"),
    ).toHaveLength(1);
  });
});
