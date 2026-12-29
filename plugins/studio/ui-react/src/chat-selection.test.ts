import { expect, it } from "bun:test";
import {
  canvasRange,
  passageChanges,
  revisedPassage,
  rewritePrompt,
  rewriteReply,
  type RewriteRequest,
} from "./chat-selection";
const request: RewriteRequest = {
  body: "PRIVATE Hello world.",
  from: 8,
  to: 20,
  text: "Hello world.",
  baseContentHash: "base",
  existing: new Set(["old"]),
};
const user = {
  id: "user",
  role: "user",
  content: rewritePrompt(request.text),
} as const;
const reply = {
  id: "new",
  role: "assistant",
  content: "Hello again!",
} as const;
it("stages only the quoted selection and pairs a fresh text answer with that request", () => {
  expect(user.content).not.toContain("PRIVATE");
  expect(user.content).toContain('Selected passage: "Hello world."');
  expect(
    rewriteReply(request, [
      {
        ...user,
        content: 'Make it friendlier.\nSelected passage: "Hello world."',
      },
      reply,
    ]),
  ).toBe(reply.content);
  expect(
    rewriteReply(request, [{ ...user, id: "old" }, reply]),
  ).toBeUndefined();
  expect(
    rewriteReply(request, [user, { ...reply, id: "old" }]),
  ).toBeUndefined();
  expect(
    rewriteReply(request, [
      { ...user, content: rewritePrompt("another passage") },
      reply,
    ]),
  ).toBeUndefined();
  expect(
    rewriteReply(request, [user, { ...reply, content: "  " }]),
  ).toBeUndefined();
  expect(
    rewriteReply(request, [
      user,
      { ...reply, toolCalls: [{ toolName: "system_update", ok: true }] },
    ]),
  ).toBeUndefined();
});
it("keeps the selected occurrence and surrounding line endings in a Windows document", () => {
  const body = "x\r\nfox\r\nfox\r\nend";
  const range = canvasRange(body, 6, 10);
  expect(range).toEqual({ body, from: 8, to: 13 });
  expect(body.slice(range?.from, range?.to)).toBe("fox\r\n");
  expect(canvasRange(body, 4, 4)).toBeUndefined();
  expect(canvasRange(body, 0, 200)).toBeUndefined();
});
it("applies just accepted changes at their original offsets even when lengths differ", () => {
  const original = "Red foxes jump over red stones.";
  const changes = passageChanges(
    original,
    "Golden foxes jump over blue stones.",
  );
  expect(changes).toHaveLength(2);
  expect(revisedPassage(original, changes, new Set([1]))).toBe(
    "Red foxes jump over blue stones.",
  );
  expect(revisedPassage(original, changes, new Set([0, 1]))).toBe(
    "Golden foxes jump over blue stones.",
  );
  expect(revisedPassage(original, changes, new Set())).toBe(original);
  expect(passageChanges(original, original)).toEqual([]);
});
it("round trips markdown, whitespace, repeated phrases, emoji and multilingual passages without trimming", () => {
  for (const [before, after] of [
    ["**One**\n\nTwo.", "One\nTwo!\n"],
    ["👩‍🌾 grows 🌻", "👩‍🌾 grows 🌷 and 🌹"],
    ["古い文章。", "新しい文章。"],
    ["\t x \r\n y", " x\ny  "],
    ["and and and", "and then and"],
    ["a", ""],
    ["", "b"],
  ] as const) {
    const changes = passageChanges(before, after);
    expect(revisedPassage(before, changes, new Set(changes.keys()))).toBe(
      after,
    );
  }
});
it("keeps high-distance rewrites bounded and fully reviewable", () => {
  const before = "old ".repeat(2000),
    after = "new ".repeat(2000);
  expect(passageChanges(before, after)).toEqual([{ start: 0, before, after }]);
});
