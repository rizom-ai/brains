import { it, expect } from "bun:test";
import { taskThreads, taskPages } from "./studio-chat-tasks";

it("limits live status observers with thousands of jobs while retaining every approval", () => {
  const threads = Array.from({ length: 1000 }, (_, i) => ({
    id: `thread-${i}`,
    title: "Thread",
    lastActiveAt: "2026-09-01T08:00:00Z",
    pendingApprovals: 1,
  }));
  const pages = taskPages(threads, (id) =>
    Array.from(
      { length: Number(id.split("-")[1]) % 13 },
      (_, index) => `${id}-${index}`,
    ),
  );
  expect(
    Math.max(
      ...pages.map((page) => page.reduce((n, g) => n + g.ids.length, 0)),
    ),
  ).toBe(12);
  expect(pages.flat().map((group) => group.thread.id)).toEqual(
    threads.map((thread) => thread.id),
  );
  expect(
    pages.flatMap((page) => page.flatMap((group) => group.ids)),
  ).toHaveLength(5994);
});

it("discards results returned after the task center closes", async () => {
  const controller = new AbortController();
  const request = taskThreads(
    {
      async listSessions() {
        controller.abort(new Error("Closed"));
        return [];
      },
    },
    controller.signal,
  );
  await expect(request).rejects.toThrow("Closed");
});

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
