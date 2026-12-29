import { expect, it } from "bun:test";
import { ChatApiError } from "@brains/contracts/chat";
import {
  ChatRecovery,
  chatRecoveryMessage,
  retryChatRead,
} from "./chat-recovery";

it("bounds network retries and never retries access errors, invalid responses, conflicts or rate limits", () => {
  const network = new TypeError("private detail");
  for (const cause of [network, new ChatApiError("read", 503)]) {
    expect([0, 1, 2, 3].map((n) => retryChatRead(n, cause))).toEqual([
      true,
      true,
      false,
      false,
    ]);
  }
  for (const code of [400, 401, 403, 404, 409, 413, 429])
    expect(retryChatRead(0, new ChatApiError("read", code))).toBe(false);
  expect(
    retryChatRead(0, new ChatApiError("read", 502, "invalid-response")),
  ).toBe(false);
  expect(chatRecoveryMessage(network, "Draft sync")).toBe(
    "Draft sync: Check your connection and retry.",
  );
  expect(
    chatRecoveryMessage(new ChatApiError("private detail", 403), "Canvas"),
  ).toContain("Check your signed-in account");
});

it("resets the retry budget only after recovery and cancels scheduled work", async () => {
  const recovery = new ChatRecovery();
  let calls = 0;
  const retry = (): void => {
    calls++;
  };
  const cause = new ChatApiError("read", 503);
  expect(recovery.schedule(cause, retry)).toBe(true);
  expect(recovery.schedule(cause, retry)).toBe(true);
  expect(recovery.schedule(cause, retry)).toBe(false);
  recovery.reset();
  expect(recovery.schedule(cause, retry)).toBe(true);
  recovery.reset();
  await Bun.sleep(1050);
  expect(calls).toBe(0);
});
