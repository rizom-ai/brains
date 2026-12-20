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
      `Expected one raw broadcast guard, found ${overrides.length}`,
    );
  }
  return guard;
}

const guard = only(
  config.overrides.filter((override) =>
    restrictionsOf(override).some((entry) =>
      says(entry, "broadcast(channel, payload)"),
    ),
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

// A plugin context's messaging has no raw send, so the type system refuses a
// raw `messaging.send`; a raw broadcast through any bus is left to this guard.
describe("raw broadcast guard", () => {
  test("covers entity, plugin, interface, shared, shell, package and site production source, but not the message bus", () => {
    expect(guard.files).toEqual(
      expect.arrayContaining([
        "**/entities/*/src/**/*.ts",
        "**/plugins/*/src/**/*.ts",
        "**/interfaces/*/src/**/*.ts",
        "**/shared/*/src/**/*.ts",
        "**/shell/*/src/**/*.ts",
        "**/packages/*/src/**/*.ts",
        "**/sites/*/src/**/*.ts",
      ]),
    );
    expect(guard.excludeFiles).toEqual(
      expect.arrayContaining([
        "**/shell/messaging-service/**",
        "**/*.test.ts",
        "**/src/test/**",
      ]),
    );
  });

  test.each([
    "await this.messageBus.send({ type: 'a', payload: {}, sender: 'shell', broadcast: true });",
    "messageBus.send({ broadcast: true, type: 'a', payload: {}, sender: 'shell' });",
    "void bus.send({ type, payload, sender, broadcast: true }).catch(() => undefined);",
    "this.bus.send({ type: 'a', payload: {}, sender: 'x', broadcast: true });",
  ])("rejects %s", async (code) => {
    expect(await violations(code)).toEqual([
      expect.stringContaining("broadcastChannel"),
    ]);
  });

  test.each([
    "await broadcastChannel(this.messageBus, shellReadyChannel, { timestamp }, 'shell');",
    "context.messaging.broadcast(initialSyncCompletedChannel, { success: true });",
    "await messageBus.send({ type: 'a', payload: {}, sender: 'shell' });",
    "await messageBus.send({ type: 'a', payload: {}, sender: 'shell', broadcast: false });",
    "channel.send({ type, payload: message.payload });",
  ])("allows %s", async (code) => {
    expect(await violations(code)).toEqual([]);
  });

  test("keeps the restrictions every source file carries", async () => {
    expect(await violations("Bun.spawnSync(['ls']);")).toHaveLength(1);
    expect(
      await violations("read({ visibilityScope: 'restricted' });"),
    ).toHaveLength(1);
  });
});
