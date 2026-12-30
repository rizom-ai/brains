import { AppFetchProvider } from "@brains/app-ui-react";
import type { ChatSession } from "@brains/contracts/chat";
import { projectEntryItem } from "@brains/contracts/studio-entry-context";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { untilIdle } from "../../test/fixtures/settled";
import { conversationEntry } from "./chat-conversations";
import { createStudioQueryClient } from "./query-client";
import { StudioChatDraftStore } from "./studio-chat-drafts";
import Project, { projectThreads } from "./studio-project";
function thread(id: string, target: string, project = true): ChatSession {
  return {
    id,
    title: "Same name",
    lastActiveAt: "2026-01-01T00:00:00Z",
    contextHandoff: {
      version: 1,
      titleSeed: "Same name",
      sourceId: project ? "studio-project" : "studio-entry",
      itemId: project ? `${crypto.randomUUID()}:${target}` : target,
    },
  };
}
it("groups only project handoffs and explicitly linked conversations, never by title or membership", () => {
  const threads = [
    thread("a", "series:a"),
    thread("b", "series:a"),
    thread("wrong", "topic:a"),
    thread("member", "note:one", false),
    thread("other-project", "topic:b"),
    thread("regular", "series:a", false),
    { ...thread("archived", "series:a"), archived: true },
    { ...thread("request", "series:a"), pendingApprovals: 1 },
  ];
  expect(
    projectThreads(threads, "series:a", new Set(["member"]), ["member"]).map(
      (t) => t.id,
    ),
  ).toEqual(["member", "request", "a", "b"]);
  expect(
    projectThreads(threads, "series:a", new Set(), []).map((t) => t.id),
  ).toEqual(["request", "a", "b"]);
});
it("links every independent project conversation back to the exact collection", () => {
  const a = thread("one", "series:a:b");
  const b = thread("two", "series:a:b");
  expect(a.contextHandoff?.itemId).not.toBe(b.contextHandoff?.itemId);
  expect(conversationEntry(a)).toEqual({
    entityType: "series",
    entityId: "a:b",
    title: "Same name",
  });
  expect(projectEntryItem("series:a:b")).toBeNull();
  expect(projectEntryItem(`${crypto.randomUUID()}:series:`)).toBeNull();
});

describe("the conversations of a project", () => {
  const project = `work-${"a".repeat(64)}`;
  let restoreGlobals: RestoreGlobals;
  let root: Root;
  let queries: QueryClient;
  let visited: string[];
  let goals: string[];
  /** What was asked of the brain, for the test to answer. */
  let asked: {
    path: string;
    body: Record<string, unknown>;
    reply: (response: Response) => void;
  }[];

  const fetch = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const path = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith("/context-sessions") || body.projectLink)
      return new Promise((reply) => asked.push({ path, body, reply }));
    return path.endsWith("/continuity")
      ? Response.json(continuity)
      : Response.json({ sessions: [thread("regular", "note:one", false)] });
  };
  const continuity = {
    since: 0,
    pins: [],
    read: [],
    projectLinks: [],
    draft: { text: "", revision: "" },
    conflict: false,
  };
  const settle = (): Promise<void> => untilIdle(() => queries.isFetching() > 0);
  const button = (label: string): HTMLButtonElement => {
    const found = [...document.querySelectorAll("button")].find(
      (one) => one.textContent === label,
    );
    if (!found) throw new Error(`No ${label}: ${document.body.textContent}`);
    return found;
  };
  async function press(label: string): Promise<void> {
    await act(async () => button(label).click());
    await settle();
  }
  async function reply(response: Response): Promise<void> {
    await act(async () => asked.at(-1)?.reply(response));
    await settle();
  }
  const failure = (): Response =>
    Response.json({ error: "lost" }, { status: 502 });
  const alert = (): string | undefined =>
    document.querySelector('[role="alert"]')?.textContent;

  beforeEach(async () => {
    const windowInstance = new Window({ url: "http://brain.test/chat" });
    restoreGlobals = installDomGlobals(windowInstance, {
      Event: windowInstance.Event,
      HTMLInputElement: windowInstance.HTMLInputElement,
      getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
    });
    queries = createStudioQueryClient();
    visited = [];
    goals = [];
    asked = [];
    const page = document.createElement("div");
    page.setAttribute("data-studio-root", "");
    page.setAttribute("data-studio-principal-id", "u-mara");
    document.body.append(page);
    root = createRoot(page);
    await act(async () =>
      root.render(
        createElement(
          QueryClientProvider,
          { client: queries },
          createElement(
            AppFetchProvider,
            { fetch },
            createElement(Project, {
              apiPath: "/api/chat",
              title: "Harbor",
              draftStore: new StudioChatDraftStore(),
              visit: (id) => visited.push(id),
              entityType: "project",
              entityId: project,
              page: { entities: [], count: 0 },
              selected: [],
              select: () => undefined,
              goal: "Submit",
              setGoal: (goal) => goals.push(goal),
            }),
          ),
        ),
      ),
    );
    await settle();
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    queries.clear();
    restoreGlobals();
  });

  it("starts one, and asks for the same one again when the answer was lost", async () => {
    await press("New project chat");
    expect(button("Opening…").disabled).toBe(true);
    await reply(failure());
    expect(alert()).toBe(
      "Could not open project chat. Check access and retry.",
    );
    expect(visited).toEqual([]);
    expect(goals).toEqual([]);

    await press("New project chat");
    expect(alert()).toBeUndefined();
    await reply(Response.json({ conversationId: "opened" }));
    expect(visited).toEqual(["opened"]);
    expect(goals).toEqual([""]);
    expect(button("New project chat").disabled).toBe(false);

    await press("New project chat");
    const [first, again, next] = asked.map(({ body }) => body["itemId"]);
    expect(again).toBe(first);
    expect(next).not.toBe(first);
  });

  it("does not open one that was started before the page was left", async () => {
    await press("New project chat");
    await act(async () => root.render(null));
    await reply(Response.json({ conversationId: "opened" }));
    expect(visited).toEqual([]);
    expect(goals).toEqual([]);
  });

  it("does not open one for the next account that is signed in", async () => {
    await press("New project chat");
    document
      .querySelector("[data-studio-root]")
      ?.setAttribute("data-studio-principal-id", "u-tomas");
    await reply(Response.json({ conversationId: "opened" }));
    expect(visited).toEqual([]);
    expect(goals).toEqual([]);
    expect(button("New project chat").disabled).toBe(false);
    await press("New project chat");
    const [first, next] = asked.map(({ body }) => body["itemId"]);
    expect(next).not.toBe(first);
  });

  it("links one, and says when that could not be confirmed", async () => {
    const link = document.querySelector("select");
    if (!link) throw new Error("No conversation to link");
    const choose = (): Promise<void> =>
      act(async () => {
        link.value = "regular";
        link.dispatchEvent(new Event("change", { bubbles: true }));
      });
    await choose();
    expect(link.disabled).toBe(true);
    await reply(failure());
    expect(alert()).toContain("Links unavailable.");
    expect(link.disabled).toBe(false);
    await press("Retry");
    expect(alert()).toBeUndefined();

    await choose();
    await reply(Response.json(continuity));
    expect(asked.map(({ body }) => body["projectLink"])).toEqual([
      { projectId: project, conversationId: "regular", linked: true },
      { projectId: project, conversationId: "regular", linked: true },
    ]);
    expect(alert()).toBeUndefined();
    expect(link.disabled).toBe(false);
  });
});
