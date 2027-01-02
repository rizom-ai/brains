import { afterEach, describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import type { BrainSignInNetwork } from "../src/brain-sign-in";
import { BrainSignIn, BrainSignInError } from "../src/brain-sign-in";
import { behindProxy } from "./fixtures/behind-proxy";
import {
  A,
  B,
  closeBrains,
  linkA,
  PUBLIC_ADDRESS,
  twoBrains,
} from "./fixtures/two-brains";

afterEach(closeBrains);

/** What one network may start in ten minutes, and all of them together. */
const PER_NETWORK = 30;
const TOGETHER = 1_000;
/** Of those: by networks that started one already, or that cannot be told apart. */
const AGAIN = 200;

/** A network of its own for each `index`. */
const network = (index: number): string =>
  `198.${18 + Math.floor(index / 256)}.${index % 256}.1`;

const errorSchema = z.object({
  error: z.string(),
  error_description: z.string(),
});

function times<T>(
  count: number,
  run: (index: number) => Promise<T>,
): Promise<T[]> {
  return Array.from({ length: count }, (_, index) => index).reduce(
    async (done, index) => [...(await done), await run(index)],
    Promise.resolve<T[]>([]),
  );
}

interface Harness {
  signIn: BrainSignIn;
  /** The hosts whose OpenID configuration was read, in order. */
  read: string[];
  at: (seconds: number) => void;
  /** What the other brains answer; unset, they answer as brains do. */
  answer: (response: (() => Response) | undefined) => void;
}

/** B on its own, asked by whoever: other brains only answer discovery. */
function harness(): Harness {
  let now = 1_000_000;
  let answer: (() => Response) | undefined;
  const read: string[] = [];
  const network: BrainSignInNetwork = {
    resolveAddresses: async () => [{ address: PUBLIC_ADDRESS, family: 4 }],
    fetch: async (_input, init) => {
      const host = new Headers(init?.headers).get("host") ?? "";
      read.push(host);
      const issuer = `https://${host}`;
      return (
        answer?.() ??
        Response.json({
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          jwks_uri: `${issuer}/.well-known/jwks.json`,
        })
      );
    },
  };
  const unused = (): never => {
    throw new Error("not used here");
  };
  return {
    read,
    at: (seconds): void => {
      now = 1_000_000 + seconds * 1000;
    },
    answer: (response): void => {
      answer = response;
    },
    signIn: new BrainSignIn({
      network,
      now: () => now,
      resolveSessionUserId: async (request) =>
        request.headers.get("x-person") ?? undefined,
      hasLinkedIssuer: async () => true,
      recordFailure: async () => undefined,
      link: unused,
      resolveLinked: unused,
      linkMatrixAccount: unused,
      recordMatrixIgnored: unused,
      createSession: unused,
      invitations: { open: unused, accept: unused, homePath: () => "/" },
    }),
  };
}

/** One start, answered with its status. */
async function start(
  { signIn }: Harness,
  visitor: string | undefined,
  { domain = "a.example", person }: { domain?: string; person?: string } = {},
): Promise<number> {
  try {
    await signIn.start(
      new Request(`${B}/auth/brain-sign-in/start`, {
        method: "POST",
        headers: person ? { "x-person": person } : {},
      }),
      B,
      { mode: person ? "link" : "sign-in", domain },
      visitor,
    );
    return 200;
  } catch (error) {
    if (error instanceof BrainSignInError) return error.status;
    throw error;
  }
}

describe("starting a sign-in through another brain", () => {
  it("is refused with 429 past the limit of one network, and says what to do", async () => {
    const brains = await twoBrains();
    await linkA(brains);
    const request = (): Request =>
      new Request(`${B}/auth/brain-sign-in/start`, {
        method: "POST",
        headers: { origin: B, "content-type": "application/json" },
        body: JSON.stringify({ mode: "sign-in", domain: "a.example" }),
      });

    const statuses = await times(
      31,
      async (index) =>
        (await brains.b.handleRequest(request(), `203.0.113.${index + 1}`))
          .status,
    );

    expect(statuses.slice(0, 30).every((status) => status === 200)).toBe(true);
    expect(statuses[30]).toBe(429);
    const refused = await brains.b.handleRequest(request(), "203.0.113.200");
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
    const { error, error_description: message } = errorSchema.parse(
      await refused.json(),
    );
    expect(error).toBe("rate_limited");
    expect(message).toContain("passkey");
    // Another network is not held to it.
    expect(
      (await brains.b.handleRequest(request(), "198.51.100.7")).status,
    ).toBe(200);
    // Every start of the burst was answered from one read of A.
    expect(
      brains.network.fetched.filter(
        (url) => url === `${A}/.well-known/openid-configuration`,
      ),
    ).toHaveLength(1);
  });

  it("is open to the network again once the window has passed", async () => {
    const brain = harness();
    await times(30, () => start(brain, "203.0.113.1"));
    expect(await start(brain, "203.0.113.1")).toBe(429);

    brain.at(10 * 60 + 1);

    expect(await start(brain, "203.0.113.1")).toBe(200);
  });

  it("keeps no more waiting sign-ins than its bound, and lets signed-in people through", async () => {
    const brain = harness();
    const visitor = (index: number): string =>
      `198.${18 + Math.floor(index / 256)}.${index % 256}.1`;
    const statuses = await times(1_001, (index) =>
      start(brain, visitor(index)),
    );

    expect(statuses.filter((status) => status === 200)).toHaveLength(1_000);
    expect(statuses.at(-1)).toBe(429);
    expect(await start(brain, "203.0.113.1", { person: "usr_ada" })).toBe(200);
  });

  it("stays open to everyone who starts for the first time when a few networks start all they can", async () => {
    const brain = harness();
    const few = await times(40 * PER_NETWORK, (index) =>
      start(brain, network(index % 40)),
    );
    expect(few.filter((status) => status === 200)).toHaveLength(40 + AGAIN);

    const rest = TOGETHER - 40 - AGAIN;
    const first = await times(rest, (index) =>
      start(brain, network(40 + index)),
    );
    expect(first.every((status) => status === 200)).toBe(true);
    expect(await start(brain, network(40 + rest))).toBe(429);

    brain.at(10 * 60 + 1);
    expect(await start(brain, network(0))).toBe(200);
    expect(await start(brain, network(0))).toBe(200);
  });

  it("takes nothing from first starts for a visitor who starts again", async () => {
    const brain = harness();
    const twice = await times(AGAIN, async (index) => [
      await start(brain, network(index)),
      await start(brain, network(index)),
    ]);
    expect(twice.flat().every((status) => status === 200)).toBe(true);
    expect(await start(brain, network(0))).toBe(429);
    expect(await start(brain, network(AGAIN))).toBe(200);
  });

  it("counts each visitor Cloudflare names apart, with no proxy configured", async () => {
    const brain = harness();
    const visitor = (address: string): string | undefined =>
      behindProxy({
        "cf-connecting-ip": address,
        "x-forwarded-for": "172.68.10.20",
      });
    await times(30, () => start(brain, visitor("203.0.113.5")));
    expect(await start(brain, visitor("203.0.113.5"))).toBe(429);
    expect(await start(brain, visitor("198.51.100.9"))).toBe(200);
  });

  it.each([
    // None of them can be known to be new.
    { who: "strangers", person: undefined, together: AGAIN },
    { who: "signed-in people", person: "usr_ada", together: TOGETHER },
  ])(
    "holds $who behind a proxy it was not told about to $together together, not to one network's limit",
    async ({ person, together }) => {
      const brain = harness();
      const from = (address: string): Promise<number> =>
        start(
          brain,
          behindProxy({ "x-forwarded-for": address }),
          person === undefined ? {} : { person },
        );
      await times(30, () => from("203.0.113.5"));
      expect(await from("198.51.100.9")).toBe(200);

      const statuses = await times(TOGETHER, () => from("203.0.113.5"));
      expect(statuses.filter((status) => status === 200)).toHaveLength(
        together - 31,
      );
      expect(statuses.at(-1)).toBe(429);
    },
  );

  it("reads a brain's configuration again after a minute", async () => {
    const brain = harness();
    await start(brain, "203.0.113.1");
    await start(brain, "203.0.113.1");
    expect(brain.read).toEqual(["a.example"]);
    await start(brain, "203.0.113.1", { domain: "c.example" });
    expect(brain.read).toEqual(["a.example", "c.example"]);

    brain.at(61);

    await start(brain, "203.0.113.1");
    expect(brain.read).toEqual(["a.example", "c.example", "a.example"]);
  });

  it("reads it once for starts that come together", async () => {
    const brain = harness();
    await Promise.all([
      start(brain, "203.0.113.1"),
      start(brain, "198.51.100.1"),
    ]);
    expect(brain.read).toEqual(["a.example"]);
  });

  it("does not ask a brain that just failed again, but soon after", async () => {
    const brain = harness();
    brain.answer(() => new Response("Down", { status: 503 }));
    expect(await start(brain, "203.0.113.1")).toBe(400);
    expect(await start(brain, "203.0.113.1")).toBe(400);
    expect(brain.read).toEqual(["a.example"]);

    brain.answer(undefined);
    brain.at(11);

    expect(await start(brain, "203.0.113.1")).toBe(200);
  });
});
