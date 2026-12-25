import { beforeEach, describe, expect, test } from "bun:test";
import {
  commentActContract,
  commentListContract,
  commentWaitContract,
} from "@brains/contracts";
import { createMockShell } from "@brains/plugins/test";
import { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import { createEditorRoutes } from "../src/editor-routes";
import { studioContextOn } from "./studio-plugins";

let shell: ReturnType<typeof createMockShell>;
let asked: unknown[];
beforeEach(() => {
  shell = createMockShell();
  asked = [];
});

function keeps(channel: string, data: unknown): void {
  shell.getMessageBus().subscribe(channel, async (message) => {
    asked.push(message.payload);
    return { success: true, data };
  });
}

interface CallOptions {
  body?: unknown;
  origin?: string;
  signedIn?: boolean;
}

async function call(
  path: string,
  options: CallOptions = {},
): Promise<{ status: number; body: unknown }> {
  const context = await studioContextOn(shell);
  const routes = createEditorRoutes({
    routePath: "/studio",
    getContext: () => context,
    getEntityDisplay: () => undefined,
    workspaceRegistry: new StudioWorkspaceRegistry(),
    resolveAuthPrincipal: async () =>
      options.signedIn === false
        ? undefined
        : {
            userId: "noor",
            personId: "person",
            displayName: "Noor Reed",
            role: "trusted",
            status: "active",
            permissionLevel: "trusted",
            isAnchor: false,
          },
  });
  const method = options.body === undefined ? "GET" : "POST";
  const url = new URL(`https://example.com/studio/api/${path}`);
  const route = routes.find(
    (one) => one.path === url.pathname && one.method === method,
  );
  if (!route) throw new Error(`Missing ${method} ${path}`);
  const response = await route.handler(
    new Request(url, {
      method,
      headers: {
        "content-type": "application/json",
        origin: options.origin ?? "https://example.com",
      },
      ...(options.body === undefined
        ? {}
        : { body: JSON.stringify(options.body) }),
    }),
  );
  return { status: response.status, body: await response.json() };
}

const person = {
  userId: "noor",
  displayName: "Noor Reed",
  permissionLevel: "trusted",
};
const passage = {
  quote: "The lanterns go out at eleven",
  before: "",
  after: ", before the last ferry.",
};
const thread = {
  id: "note:lantern-night:20261224T140200Z",
  entityType: "note",
  entityId: "lantern-night",
  passage,
  created: "2026-12-24T14:02:00.000Z",
  remarks: [
    {
      by: "noor",
      name: "Noor Reed",
      at: "2026-12-24T14:02:00.000Z",
      text: "Is eleven right?",
    },
  ],
};
const entry = "type=note&id=lantern-night";

describe("comments in Studio", () => {
  test("are none, and said to be none, in a brain that keeps none", async () => {
    expect(await call(`comments?${entry}`)).toEqual({
      status: 200,
      body: {
        available: false,
        threads: [],
        proposals: [],
        me: "noor",
        admin: false,
      },
    });
    expect(
      (
        await call("comments", {
          body: { act: "resolve", threadId: thread.id },
        })
      ).status,
    ).toBe(503);
  });

  test("are listed for the person who is signed in", async () => {
    const proposal = {
      ...thread,
      id: "note:lantern-night:20261224T134000Z-1a2b3c4d5e",
      proposed: { place: "Lantern night" },
    };
    keeps(commentListContract.name, {
      threads: [thread],
      proposals: [proposal],
    });
    expect(await call(`comments?${entry}`)).toEqual({
      status: 200,
      body: {
        available: true,
        threads: [thread],
        proposals: [proposal],
        me: "noor",
        admin: false,
      },
    });
    expect(asked).toEqual([
      { entityType: "note", entityId: "lantern-night", person },
    ]);
    expect((await call("comments?type=note")).status).toBe(400);
    expect((await call(`comments?${entry}`, { signedIn: false })).status).toBe(
      401,
    );
  });

  test("are written as the person who is signed in, whatever the request says", async () => {
    keeps(commentActContract.name, { thread });
    const open = {
      act: "open",
      entityType: "note",
      entityId: "lantern-night",
      passage,
      text: "Is eleven right?",
    };
    expect(
      await call("comments", {
        body: { ...open, person: { ...person, userId: "tomas" } },
      }),
    ).toEqual({ status: 200, body: { thread } });
    expect(asked).toEqual([{ action: open, person }]);
  });

  test("refuse what is no action, and a request from another site", async () => {
    keeps(commentActContract.name, { thread });
    expect((await call("comments", { body: { act: "shout" } })).status).toBe(
      400,
    );
    expect(
      (await call("comments", { body: { act: "answer", threadId: "x" } }))
        .status,
    ).toBe(400);
    expect(
      (
        await call("comments", {
          body: { act: "resolve", threadId: thread.id },
          origin: "https://evil.test",
        })
      ).status,
    ).toBe(403);
    expect(asked).toEqual([]);
  });

  test("give no news of an entry the person cannot read", async () => {
    keeps(commentWaitContract.name, { seen: "feed:1" });
    expect((await call(`comment-news?${entry}`)).status).toBe(404);
    expect(asked).toEqual([]);
  });
});
