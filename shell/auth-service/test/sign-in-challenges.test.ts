import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  setDefaultTimeout,
  setSystemTime,
} from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ChannelDescriptor } from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { AuthRuntimeDatabase, AuthService } from "../src";
import { invalidateRestoredAccess } from "../src/restore";
import { behindProxy } from "./fixtures/behind-proxy";
import {
  createAuthenticator,
  type Authenticator,
} from "./fixtures/virtual-authenticator";

// Thousands of requests in a row take a few seconds, more on a busy machine.
setDefaultTimeout(60_000);

const ORIGIN = "https://brain.example.com";
/** What the host resolves for everyone behind a proxy it was not told about. */
const UNNAMED_PROXY = behindProxy({ "x-forwarded-for": "203.0.113.7" });
const STRANGER = "203.0.113.7";
const TEN_MINUTES = 10 * 60 * 1000;

const optionsSchema = z.looseObject({ challenge: z.string() });
type Options = z.output<typeof optionsSchema>;
type Answer = Awaited<ReturnType<Authenticator["signIn"]>>;

interface Brain {
  service: AuthService;
  storageDir: string;
  owner: Authenticator;
}

const dirs: string[] = [];
const services: AuthService[] = [];
let brain: Brain;

beforeEach(async () => {
  brain = await newBrain();
});

afterEach(async () => {
  setSystemTime();
  await Promise.all(services.splice(0).map((service) => service.close()));
  await Promise.all(
    dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

async function start(storageDir: string): Promise<AuthService> {
  const service = new AuthService({
    storageDir,
    issuer: ORIGIN,
    getChannelDescriptor: (type): ChannelDescriptor => ({
      type,
      displayName: "Email",
      subjectLabel: "Email address",
    }),
  });
  services.push(service);
  await service.initialize();
  return service;
}

/** A brain whose owner has a passkey. */
async function newBrain(): Promise<Brain> {
  const storageDir = await mkdtemp(join(tmpdir(), "brains-sign-in-"));
  dirs.push(storageDir);
  const service = await start(storageDir);
  const { userId } = await service.createUser({
    displayName: "Mira Reyes",
    role: "admin",
  });
  const { setupUrl } = await service.startPasskeyRegistrationForUser(
    userId,
    {},
    { type: "email", subject: "mira@example.com" },
  );
  const token = setupUrl && new URL(setupUrl).searchParams.get("token");
  if (!token) throw new Error("expected a setup link");
  const at = (step: string): string =>
    `/webauthn/register/${step}?setup_token=${encodeURIComponent(token)}`;
  const owner = createAuthenticator();
  const options = optionsSchema.parse(
    await (await post(service, at("options"), {})).json(),
  );
  expect(
    (await post(service, at("verify"), await owner.register(options, ORIGIN)))
      .status,
  ).toBe(200);
  return { service, storageDir, owner };
}

function post(
  service: AuthService,
  path: string,
  body: unknown,
  visitor?: string,
): Promise<Response> {
  return service.handleRequest(
    new Request(`${ORIGIN}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    visitor,
  );
}

async function ask(service: AuthService, visitor?: string): Promise<Options> {
  const response = await post(service, "/webauthn/auth/options", {}, visitor);
  expect(response.status).toBe(200);
  return optionsSchema.parse(await response.json());
}

const send = async (
  service: AuthService,
  answer: Answer,
  visitor?: string,
): Promise<number> =>
  (await post(service, "/webauthn/auth/verify", answer, visitor)).status;

/** `count` runs, ten at a time. */
async function times(
  count: number,
  run: (index: number) => Promise<unknown>,
): Promise<void> {
  const tens = Array.from({ length: count / 10 }, (_, ten) => ten * 10);
  await tens.reduce(async (done, from) => {
    await done;
    await Promise.all(Array.from({ length: 10 }, (_, one) => run(from + one)));
  }, Promise.resolve());
}

/** The sign-in challenges the brain keeps. */
async function kept(): Promise<number> {
  const database = new AuthRuntimeDatabase({ storageDir: brain.storageDir });
  await database.start();
  try {
    const { rows } = await database.client.execute(
      "SELECT challenge_hash FROM webauthn_challenges WHERE kind = 'authentication'",
    );
    return rows.length;
  } finally {
    await database.stop();
  }
}

describe("somebody who only asks to sign in", () => {
  it.each([
    { from: "one network", visitor: (): string | undefined => STRANGER },
    {
      from: "many networks",
      visitor: (index: number): string | undefined =>
        `198.18.${index % 250}.${1 + Math.floor(index / 250)}`,
    },
    {
      from: "behind a proxy the brain was not told about",
      visitor: (): string | undefined => UNNAMED_PROXY,
    },
  ])("leaves nothing behind, and the owner in, $from", async ({ visitor }) => {
    const { service, owner } = brain;
    const mine = await ask(service, visitor(0));
    await times(2_000, (index) => ask(service, visitor(index)));
    expect(await kept()).toBe(0);

    // What the owner asked for before all that, and what they ask for now.
    expect(
      await send(service, await owner.signIn(mine, ORIGIN), visitor(0)),
    ).toBe(200);
    const now = await ask(service, visitor(0));
    expect(
      await send(service, await owner.signIn(now, ORIGIN), visitor(0)),
    ).toBe(200);
  });
});

describe("a challenge to sign in with", () => {
  it("works once", async () => {
    const { service, owner } = brain;
    const answer = await owner.signIn(await ask(service), ORIGIN);
    expect(await send(service, answer)).toBe(200);
    expect(await send(service, answer)).toBe(400);
  });

  it("works once when the same answer comes twice at the same moment", async () => {
    const { service, owner } = brain;
    const answer = await owner.signIn(await ask(service), ORIGIN);
    const statuses = await Promise.all([
      send(service, answer),
      send(service, answer),
    ]);
    expect(statuses.sort()).toEqual([200, 400]);
  });

  it("works for ten minutes, also for one that was used", async () => {
    const { service, owner } = brain;
    const asked = Date.now();
    const [used, late] = [await ask(service), await ask(service)];
    const inTime = await ask(service);
    const answer = await owner.signIn(used, ORIGIN);
    expect(await send(service, answer)).toBe(200);

    setSystemTime(asked + TEN_MINUTES - 1_000);
    expect(await send(service, await owner.signIn(inTime, ORIGIN))).toBe(200);
    expect(await send(service, answer)).toBe(400);

    setSystemTime(asked + TEN_MINUTES + 1_000);
    expect(await send(service, await owner.signIn(late, ORIGIN))).toBe(400);
    expect(await send(service, answer)).toBe(400);
  });

  it("is forgotten once it is over, however often people sign in", async () => {
    const { service, owner } = brain;
    const signIn = async (): Promise<number> =>
      send(service, await owner.signIn(await ask(service), ORIGIN));
    await times(10, signIn);
    expect(await kept()).toBe(10);

    setSystemTime(Date.now() + TEN_MINUTES + 1_000);
    expect(await signIn()).toBe(200);
    expect(await kept()).toBe(1);
  });

  it("is the brain's own: none that somebody made or changed", async () => {
    const { service, owner } = brain;
    const real = Buffer.from((await ask(service)).challenge, "base64url");
    const changed = Array.from(real.keys(), (at) => {
      const bytes = Buffer.from(real);
      bytes[at] = (bytes[at] ?? 0) ^ 1;
      return bytes;
    });
    const made = [
      ...changed,
      real.subarray(1),
      Buffer.concat([real, Buffer.from([0])]),
      Buffer.from(crypto.getRandomValues(new Uint8Array(32))),
      Buffer.alloc(0),
    ].map((bytes) => bytes.toString("base64url"));
    const elsewhere = (await ask((await newBrain()).service)).challenge;
    // Few enough networks that each is refused for what it sent, not for how often.
    const statuses = await Promise.all(
      [...made, elsewhere].map(async (challenge, index) =>
        send(
          service,
          await owner.signIn({ challenge }, ORIGIN),
          `198.18.${index}.7`,
        ),
      ),
    );
    expect(new Set(statuses)).toEqual(new Set([400]));
    expect(await kept()).toBe(0);
  });

  it("works across a restart", async () => {
    const { service, owner, storageDir } = brain;
    const options = await ask(service);
    await service.close();
    services.splice(0);
    const again = await start(storageDir);
    expect(await send(again, await owner.signIn(options, ORIGIN))).toBe(200);
  });

  it("does not work in a brain restored from a backup", async () => {
    const { service, owner, storageDir } = brain;
    const options = await ask(service);
    await service.close();
    services.splice(0);
    await invalidateRestoredAccess(storageDir);

    const restored = await start(storageDir);
    expect(await send(restored, await owner.signIn(options, ORIGIN))).toBe(400);
    const fresh = await ask(restored);
    expect(await send(restored, await owner.signIn(fresh, ORIGIN))).toBe(200);
  });
});
