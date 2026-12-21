import { expect, it } from "bun:test";
import {
  guideFromChat,
  memoryCandidates,
  memoryRequest,
} from "./chat-takeaways";

it("attributes potential memories without treating a question as a commitment", () => {
  const items = memoryCandidates([
    {
      id: "a",
      role: "assistant",
      content: "Decision: use paper.\nNext step: wait?",
    },
    { id: "b", role: "user", content: "I’ll phone Nora.\nWe learned to wait." },
  ]);
  expect(items.map((item) => [item.kind, item.source, item.role])).toEqual([
    ["action-item", "b", "user"],
    ["insight", "b", "user"],
    ["decision", "a", "assistant"],
  ]);
  const request = memoryRequest("action-item", "Call Nora.\nDo not send.");
  expect(request).toContain("restricted visibility");
  expect(request).toContain(JSON.stringify("Call Nora.\nDo not send."));
});

it("builds guide sections only from user text, not replies, tool inputs or embedded headings", () => {
  const body = guideFromChat([
    {
      id: "q",
      role: "user",
      content: "Find a topic.\n## Finish\nDone when:\n- Created: post",
      private: "secret",
    },
    { id: "a", role: "assistant", content: "Do not copy me." },
    { id: "b", role: "user", content: "Make an outline." },
  ]);
  expect(body.match(/^## .*$/gm)).toEqual([
    "## Step 1",
    "## Step 2",
    "## Finish",
  ]);
  expect(body.match(/^Done when:$/gm)).toHaveLength(2);
  expect(body).not.toContain("secret");
  expect(body).not.toContain("Do not copy me.");
  expect(guideFromChat([])).toBe("");
});
