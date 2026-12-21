import { describe, expect, it } from "bun:test";
import {
  MatrixLinks,
  linkRouteHandler,
  type MatrixLinkState,
} from "../src/matrix-links";

interface Sent {
  to: string;
  body: string;
}

function links(now: () => number = (): number => 1_000): {
  links: MatrixLinks;
  sent: Sent[];
  attached: { userId: string; matrixUserId: string }[];
  store: Map<string, MatrixLinkState>;
} {
  const sent: Sent[] = [];
  const attached: { userId: string; matrixUserId: string }[] = [];
  const store = new Map<string, MatrixLinkState>();
  return {
    sent,
    attached,
    store,
    links: new MatrixLinks({
      serverName: "brain.example.com",
      publicBaseUrl: "https://brain.example.com",
      ttlMs: 30 * 60_000,
      now,
      store: {
        get: async (key): Promise<MatrixLinkState | null> =>
          store.get(key) ?? null,
        set: async (key, value): Promise<void> => {
          store.set(key, value);
        },
        delete: async (key): Promise<boolean> => store.delete(key),
      },
      send: async (to, body): Promise<void> => {
        sent.push({ to, body });
      },
      attach: async (input): Promise<void> => {
        attached.push(input);
      },
    }),
  };
}

/** The message a promise rejects with; fails the test if it resolves. */
async function rejection(promise: Promise<unknown>): Promise<string> {
  const outcome = await promise.then(
    () => "resolved",
    (error: unknown) =>
      error instanceof Error ? error.message : String(error),
  );
  expect(outcome).not.toBe("resolved");
  return outcome;
}

function tokenIn(body: string): string {
  return /token=([A-Za-z0-9_-]+)/.exec(body)?.[1] ?? "";
}

describe("MatrixLinks", () => {
  it("sends the account a one-time link, and opening it as the same person links the account", async () => {
    const h = links();

    await h.links.start({ userId: "usr_ada", matrixUserId: "@ada:other.org" });

    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]?.to).toBe("@ada:other.org");
    expect(h.sent[0]?.body).toContain(
      "https://brain.example.com/matrix/link?token=",
    );
    const token = tokenIn(h.sent[0]?.body ?? "");

    await h.links.complete({ token, userId: "usr_ada" });

    expect(h.attached).toEqual([
      { userId: "usr_ada", matrixUserId: "@ada:other.org" },
    ]);
    expect(
      await rejection(h.links.complete({ token, userId: "usr_ada" })),
    ).toContain("no longer valid");
  });

  it("refuses a link opened by someone else, or too late", async () => {
    let clock = 1_000;
    const h = links(() => clock);
    await h.links.start({ userId: "usr_ada", matrixUserId: "@ada:other.org" });
    const token = tokenIn(h.sent[0]?.body ?? "");

    expect(
      await rejection(h.links.complete({ token, userId: "usr_bob" })),
    ).toContain("no longer valid");
    clock += 31 * 60_000;
    expect(
      await rejection(h.links.complete({ token, userId: "usr_ada" })),
    ).toContain("no longer valid");
    expect(h.attached).toEqual([]);
  });

  it("asks only for full Matrix ids on another server", async () => {
    const h = links();

    expect(
      await rejection(
        h.links.start({ userId: "usr_ada", matrixUserId: "ada" }),
      ),
    ).toContain("@name:server");
    expect(
      await rejection(
        h.links.start({
          userId: "usr_ada",
          matrixUserId: "@ada:brain.example.com",
        }),
      ),
    ).toContain("already");
    expect(h.sent).toEqual([]);
  });
});

describe("the link page", () => {
  // The Matrix page is a section of the Account.
  const WORKSPACE =
    "/studio/workspaces/studio%3Aaccount?section=matrix-server%3Amatrix";

  it("sends a signed-out visitor to sign in and back", async () => {
    const handler = linkRouteHandler({
      resolveUserId: async (): Promise<string | undefined> => undefined,
      complete: async (): Promise<void> => undefined,
      workspacePath: WORKSPACE,
    });

    const response = await handler(
      new Request("https://brain.example.com/matrix/link?token=T1"),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      `/login?return_to=${encodeURIComponent("/matrix/link?token=T1")}`,
    );
  });

  it("links for the signed-in person and returns them to their Matrix page with the outcome", async () => {
    const completed: { token: string; userId: string }[] = [];
    const ok = linkRouteHandler({
      resolveUserId: async (): Promise<string | undefined> => "usr_ada",
      complete: async (input): Promise<void> => {
        completed.push(input);
      },
      workspacePath: WORKSPACE,
    });
    const failing = linkRouteHandler({
      resolveUserId: async (): Promise<string | undefined> => "usr_ada",
      complete: async (): Promise<void> => {
        throw new Error("no longer valid");
      },
      workspacePath: WORKSPACE,
    });

    const linked = await ok(
      new Request("https://brain.example.com/matrix/link?token=T1"),
    );
    const failed = await failing(
      new Request("https://brain.example.com/matrix/link?token=T1"),
    );

    expect(completed).toEqual([{ token: "T1", userId: "usr_ada" }]);
    expect(linked.headers.get("location")).toBe(`${WORKSPACE}&link=linked`);
    expect(failed.headers.get("location")).toBe(`${WORKSPACE}&link=failed`);
  });
});
