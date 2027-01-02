import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  setDefaultTimeout,
} from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ChannelDescriptor } from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { AuthAuditStore, AuthRuntimeDatabase, AuthService } from "../src";
import { FailedSignIns } from "../src/failed-sign-ins";
import { behindProxy } from "./fixtures/behind-proxy";
import {
  createAuthenticator,
  type Authenticator,
} from "./fixtures/virtual-authenticator";
import {
  B,
  Browser,
  closeBrains,
  linkA,
  roundTrip,
  twoBrains,
} from "./fixtures/two-brains";

// A thousand sign-ins in a row take a few seconds, more on a busy machine.
setDefaultTimeout(60_000);

const ORIGIN = "https://brain.example.com";
const DELIVERY = { type: "email", subject: "mira@example.com" };
const PASSKEY_FAILED = "auth.passkey.authentication_failed";
const BRAIN_FAILED = "auth.brain_sign_in.failed";
/** What the host resolves for everyone behind a proxy it was not told about. */
const UNNAMED_PROXY = behindProxy({ "x-forwarded-for": "203.0.113.7" });
const ATTACKER = "203.0.113.7";

/** What one network, and all of them, may fail in ten minutes. */
const PER_NETWORK = 30;
const TOGETHER = 1_000;
/** Failures of a day with a line of their own, from one network and together. */
const LINES_PER_NETWORK = 5;
const LINES = 20;

const optionsSchema = z.looseObject({ challenge: z.string() });

let storageDir: string;
let service: AuthService;
let ownerId: string;
let passkey: Authenticator;

beforeEach(async () => {
  storageDir = await mkdtemp(join(tmpdir(), "brains-failed-sign-ins-"));
  service = new AuthService({
    storageDir,
    issuer: ORIGIN,
    getChannelDescriptor: (type): ChannelDescriptor => ({
      type,
      displayName: "Email",
      subjectLabel: "Email address",
    }),
  });
  await service.initialize();
  const owner = await service.createUser({
    displayName: "Mira Reyes",
    role: "admin",
  });
  ownerId = owner.userId;
  passkey = createAuthenticator();
  expect((await recover(passkey, undefined)).status).toBe(200);
});

afterEach(async () => {
  await service.close();
  await rm(storageDir, { recursive: true, force: true });
  await closeBrains();
});

/** `count` runs in a row. */
function times<T>(
  count: number,
  run: (index: number) => Promise<T>,
): Promise<T[]> {
  return Array.from({ length: count }, (_, index) => index).reduce(
    async (done, index) => [...(await done), await run(index)],
    Promise.resolve<T[]>([]),
  );
}

function post(
  path: string,
  body: unknown,
  visitor: string | undefined,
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

/** A new setup link for the owner, opened, and the passkey it registers. */
async function recover(
  device: Authenticator,
  visitor: string | undefined,
): Promise<Response> {
  const { setupUrl } = await service.startPasskeyRegistrationForUser(
    ownerId,
    {},
    DELIVERY,
  );
  const token = setupUrl && new URL(setupUrl).searchParams.get("token");
  if (!token) throw new Error("expected a setup link");
  const at = (step: string): string =>
    `/webauthn/register/${step}?setup_token=${encodeURIComponent(token)}`;
  const options = optionsSchema.parse(
    await (await post(at("options"), {}, visitor)).json(),
  );
  return post(at("verify"), await device.register(options, ORIGIN), visitor);
}

async function signIn(
  device: Authenticator,
  visitor: string | undefined,
): Promise<Response> {
  const options = optionsSchema.parse(
    await (await post("/webauthn/auth/options", {}, visitor)).json(),
  );
  return post(
    "/webauthn/auth/verify",
    await device.signIn(options, ORIGIN),
    visitor,
  );
}

/** Anybody's failed sign-in, without an account. */
const fail = (visitor: string | undefined): Promise<Response> =>
  post("/webauthn/auth/verify", {}, visitor);

/** The owner's own passkey named, on a challenge of this brain, with a signature that is not its. */
async function forge(visitor: string | undefined): Promise<Response> {
  const options = optionsSchema.parse(
    await (await post("/webauthn/auth/options", {}, visitor)).json(),
  );
  const mine = await createAuthenticator().signIn(options, ORIGIN);
  const theirs = await passkey.signIn(options, ORIGIN);
  return post(
    "/webauthn/auth/verify",
    { ...mine, id: theirs.id, rawId: theirs.rawId },
    visitor,
  );
}

const network = (index: number): string => `198.18.${index}.7`;

async function lines(
  brain: AuthService,
  action: string,
): Promise<Awaited<ReturnType<AuthService["listAuditEvents"]>>> {
  return (await brain.listAuditEvents()).filter(
    (event) => event.action === action,
  );
}

describe("failed passkey sign-ins", () => {
  it("leave one network a few lines in the access log, the last of them with how many there were", async () => {
    await service.createUser({ displayName: "Ada", role: "trusted" });
    await times(PER_NETWORK + 200, () => fail(ATTACKER));

    const written = await lines(service, PASSKEY_FAILED);
    expect(written).toHaveLength(6);
    expect(written.filter(({ metadata }) => metadata)).toEqual([
      expect.objectContaining({ metadata: { count: PER_NETWORK - 5 } }),
    ]);
  });

  it("leave many networks no more than a day's lines", async () => {
    await times(TOGETHER + 200, (index) => fail(network(index % 50)));

    const written = await lines(service, PASSKEY_FAILED);
    expect(written).toHaveLength(LINES + 1);
    expect(
      written.flatMap(({ metadata }) => metadata?.["count"] ?? []),
    ).toEqual([TOGETHER - LINES]);
  });

  it("share one line when they come at the same moment", async () => {
    await Promise.all(
      Array.from({ length: PER_NETWORK }, () => fail(ATTACKER)),
    );

    const written = await lines(service, PASSKEY_FAILED);
    expect(written).toHaveLength(6);
    expect(
      written.flatMap(({ metadata }) => metadata?.["count"] ?? []),
    ).toEqual([PER_NETWORK - 5]);
  });

  it("count when what was sent is not JSON", async () => {
    const response = await service.handleRequest(
      new Request(`${ORIGIN}/webauthn/auth/verify`, {
        method: "POST",
        body: "{",
      }),
      ATTACKER,
    );
    expect(response.status).toBe(400);
    expect(await lines(service, PASSKEY_FAILED)).toHaveLength(1);
  });

  it("are refused past the network's limit, and another network's are not", async () => {
    const within = await times(PER_NETWORK, () => fail(ATTACKER));
    expect(within.every(({ status }) => status === 400)).toBe(true);

    const past = await fail(ATTACKER);
    expect(past.status).toBe(429);
    expect(past.headers.get("retry-after")).toBe("600");
    expect((await fail("198.51.100.9")).status).toBe(400);
  });
});

describe("an answer the WebAuthn library throws on", () => {
  type Answer = Awaited<ReturnType<Authenticator["signIn"]>>;
  const ELSEWHERE = "https://elsewhere.example";
  const withResponse = (
    answer: Answer,
    response: Partial<Answer["response"]>,
  ): Answer => ({ ...answer, response: { ...answer.response, ...response } });
  /** The same answer, from a device that only saw somebody was there. */
  const unverified = (answer: Answer): Answer => {
    const data = Buffer.from(answer.response.authenticatorData, "base64url");
    data[32] = 0x01;
    return withResponse(answer, {
      authenticatorData: data.toString("base64url"),
    });
  };

  /** The owner's passkey on a challenge of this brain, and what became of the answer on its way. */
  const send = async (
    change: (answer: Answer) => Answer,
    { origin = ORIGIN, visitor = ATTACKER } = {},
  ): Promise<Response> => {
    const options = optionsSchema.parse(
      await (await post("/webauthn/auth/options", {}, visitor)).json(),
    );
    return post(
      "/webauthn/auth/verify",
      change(await passkey.signIn(options, origin)),
      visitor,
    );
  };

  it.each<{
    what: string;
    change: (answer: Answer) => Answer;
    origin?: string;
  }>([
    {
      what: "was given to another site",
      change: (answer): Answer => answer,
      origin: ELSEWHERE,
    },
    {
      what: "names two passkeys",
      change: (answer): Answer => ({ ...answer, rawId: "other" }),
    },
    {
      what: "has no readable device data",
      change: (answer): Answer =>
        withResponse(answer, { authenticatorData: "AAAA" }),
    },
    {
      what: "has no readable signature",
      change: (answer): Answer => withResponse(answer, { signature: "AAAA" }),
    },
    { what: "did not check who was there", change: unverified },
  ])("is a failed sign-in when it $what", async ({ change, origin }) => {
    const response = await send(change, origin ? { origin } : {});
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "access_denied",
      error_description: "Passkey authentication failed",
    });
    expect(await lines(service, PASSKEY_FAILED)).toHaveLength(1);
  });

  it("counts against the network it came from, and leaves the owner in", async () => {
    await times(PER_NETWORK, () =>
      send((answer) => answer, { origin: ELSEWHERE }),
    );
    expect((await fail(ATTACKER)).status).toBe(429);
    expect((await send((answer) => answer, { origin: ELSEWHERE })).status).toBe(
      429,
    );
    expect((await signIn(passkey, ATTACKER)).status).toBe(200);
  });
});

describe("whose limit a failed sign-in counts against", () => {
  const cloudflare = (address: string): string | undefined =>
    behindProxy({
      "cf-connecting-ip": address,
      "x-forwarded-for": "172.68.10.20",
    });
  const counts = async (): Promise<unknown[]> =>
    (await lines(service, PASSKEY_FAILED)).flatMap(
      ({ metadata }) => metadata?.["count"] ?? [],
    );

  it("is each network's own, where the proxy names the visitor", async () => {
    const [one, other] = [
      cloudflare("203.0.113.5"),
      cloudflare("198.51.100.9"),
    ];
    await times(LINES_PER_NETWORK, () => fail(one));
    await times(LINES_PER_NETWORK, () => fail(other));
    // Each has its own lines, so none is shared yet.
    expect(await lines(service, PASSKEY_FAILED)).toHaveLength(
      2 * LINES_PER_NETWORK,
    );
    expect(await counts()).toEqual([]);

    await times(PER_NETWORK - LINES_PER_NETWORK, () => fail(one));
    expect((await fail(one)).status).toBe(429);
    const rest = await times(PER_NETWORK - LINES_PER_NETWORK, () =>
      fail(other),
    );
    expect(rest.every(({ status }) => status === 400)).toBe(true);
    expect((await fail(other)).status).toBe(429);
  });

  it("is everyone's together, behind a proxy the brain was not told about", async () => {
    await times(LINES, () => fail(UNNAMED_PROXY));
    expect(await lines(service, PASSKEY_FAILED)).toHaveLength(LINES);
    expect(await counts()).toEqual([]);

    const rest = await times(TOGETHER - LINES, () => fail(UNNAMED_PROXY));
    expect(rest.every(({ status }) => status === 400)).toBe(true);
    expect(await counts()).toEqual([TOGETHER - LINES]);
    expect((await fail(UNNAMED_PROXY)).status).toBe(429);
    expect((await fail(cloudflare("198.51.100.9"))).status).toBe(429);
  });
});

describe("the owner, while somebody hammers their account", () => {
  it("signs in with their passkey and recovers with a setup link, from any network, with both limits used up", async () => {
    await times(PER_NETWORK, () => forge(ATTACKER));
    await times(TOGETHER - PER_NETWORK, (index) => fail(network(index % 50)));
    expect((await forge(ATTACKER)).status).toBe(429);
    expect((await fail("192.0.2.1")).status).toBe(429);

    const signedIn = async (response: Response): Promise<unknown> => {
      const cookie = response.headers.get("set-cookie") ?? "";
      const principal = await service.resolveSession(
        new Request(ORIGIN, { headers: { cookie } }),
      );
      return principal?.userId;
    };
    const fromElsewhere = await signIn(passkey, "198.51.100.9");
    expect(await signedIn(fromElsewhere)).toBe(ownerId);
    const besideTheAttacker = await signIn(passkey, "203.0.113.200");
    expect(await signedIn(besideTheAttacker)).toBe(ownerId);

    const replacement = createAuthenticator();
    expect(await signedIn(await recover(replacement, ATTACKER))).toBe(ownerId);
    expect(await signedIn(await signIn(replacement, ATTACKER))).toBe(ownerId);
  });

  it("signs in when everybody has the address of a proxy the brain was not told about", async () => {
    await times(PER_NETWORK, () => forge(UNNAMED_PROXY));
    await times(TOGETHER - PER_NETWORK, () => fail(UNNAMED_PROXY));
    expect((await forge(UNNAMED_PROXY)).status).toBe(429);
    expect((await signIn(passkey, UNNAMED_PROXY)).status).toBe(200);

    const replacement = createAuthenticator();
    expect((await recover(replacement, UNNAMED_PROXY)).status).toBe(200);
    expect((await signIn(replacement, UNNAMED_PROXY)).status).toBe(200);
  });
});

describe("failed returns from another brain", () => {
  const comeBack = (brain: AuthService, visitor: string): Promise<Response> =>
    brain.handleRequest(
      new Request(`${B}/auth/brain-sign-in/callback?state=made-up`),
      visitor,
    );

  it("leave a few lines in the access log, and no one out", async () => {
    const brains = await twoBrains();
    await linkA(brains);
    await times(TOGETHER + 100, (index) =>
      comeBack(brains.b, network(index % 50)),
    );

    const written = await lines(brains.b, BRAIN_FAILED);
    expect(written).toHaveLength(LINES + 1);
    expect(
      written.flatMap(({ metadata }) => metadata?.["count"] ?? []),
    ).toEqual([TOGETHER - LINES]);

    const browser = new Browser(brains.network);
    browser.setCookie(
      "https://a.example",
      (await brains.a.createAuthSession(brains.personOnA)).cookie,
    );
    const { callback } = await roundTrip(browser, {
      mode: "sign-in",
      domain: "a.example",
    });
    expect(callback?.status).toBe(302);
  });
});

it("starts a new shared line, and writes failures out again, after a day", async () => {
  const database = new AuthRuntimeDatabase({ storageDir });
  await database.start();
  try {
    const before = (await new AuthAuditStore(database.db).list()).length;
    const audit = new AuthAuditStore(database.db);
    let now = 1_000_000;
    const failures = new FailedSignIns(
      () => audit,
      () => now,
    );
    const attempt = (): Promise<boolean> =>
      failures.record({ action: PASSKEY_FAILED }, ATTACKER);
    await times(8, attempt);
    now += 24 * 60 * 60 * 1000;
    await times(7, attempt);

    const written = await audit.list();
    expect(written).toHaveLength(before + 12);
    expect(
      written.flatMap(({ metadata }) => metadata?.["count"] ?? []),
    ).toEqual([2, 3]);
  } finally {
    await database.stop();
  }
});
