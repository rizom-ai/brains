import { it, expect } from "bun:test";
import { chatReadChecks, observeChatRead } from "../src/chat-read-checks";

it("only records changed outcomes, never bodies, identifiers, exception details or denied reads", async () => {
  const lines: string[] = [];
  const log = (message: string): void => {
    lines.push(message);
  };
  const report = chatReadChecks({ info: log, warn: log });
  for (const status of [403, 200, 200, 503])
    await observeChatRead(
      "draft",
      async () => new Response("private draft", { status }),
      report,
    );
  await observeChatRead(
    "sessions",
    async () =>
      new Response("private title", { headers: { "X-Chat-Omitted": "1" } }),
    report,
  );
  await expect(
    observeChatRead(
      "history",
      async () => {
        throw new Error("private error");
      },
      report,
    ),
  ).rejects.toThrow("private error");
  expect(lines).toEqual([
    "studio-chat-read draft ok",
    "studio-chat-read draft failed",
    "studio-chat-read sessions partial",
    "studio-chat-read history failed",
  ]);
});
