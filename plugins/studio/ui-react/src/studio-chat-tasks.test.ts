import { it, expect } from "bun:test";
import { taskThreads } from "./studio-chat-tasks";

it("finds outstanding approvals past page one and stops at a repeated page", async () => {
  const page = Array.from({ length: 25 }, (_, i) => ({
    id: `thread-${i}`,
    title: `Topic ${i}`,
    lastActiveAt: "2026-09-01T08:00:00Z",
  }));
  const next = [
    {
      id: "waiting",
      title: "Approval",
      lastActiveAt: "2026-09-02T09:00:00Z",
      pendingApprovals: 2,
    },
    ...page.slice(1),
  ];
  const offsets: number[] = [];
  const found = await taskThreads(
    {
      async listSessions(options) {
        const offset = options?.offset ?? 0;
        offsets.push(offset);
        if (offset > 50) throw new Error("Unexpected page");
        return offset ? next : page;
      },
    },
    new AbortController().signal,
  );
  expect(found).toHaveLength(26);
  expect(found.at(-1)?.pendingApprovals).toBe(2);
  expect(offsets).toEqual([0, 25, 50]);
});
