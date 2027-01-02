import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ChannelDescriptor } from "@brains/plugins";
import { ConsoleLogger, LogLevel } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";
import { AuthService } from "../src";
import { createPasskey } from "./fixtures/virtual-authenticator";

const ORIGIN = "https://brain.example.com";
const ELSEWHERE = "https://elsewhere.example";
const DELIVERY = { type: "email", subject: "mira@example.com" };
const FAILED = "auth.passkey.registration_failed";
const optionsSchema = z.looseObject({ challenge: z.string() });

type Answer = Awaited<ReturnType<typeof createPasskey>>;
interface Wrong {
  what: string;
  change: (answer: Answer) => Answer;
  origin?: string;
}

const withAttestation = (
  answer: Answer,
  attestationObject: string,
): Answer => ({
  ...answer,
  response: { ...answer.response, attestationObject },
});

/** The same answer, from a device that only saw somebody was there. */
function unverified(answer: Answer): Answer {
  const data = Buffer.from(answer.response.attestationObject, "base64url");
  const site = createHash("sha256").update(new URL(ORIGIN).hostname).digest();
  data[data.indexOf(site) + site.length] = 0x41;
  return withAttestation(answer, data.toString("base64url"));
}

/** What the WebAuthn library throws on instead of answering that it is wrong. */
const WRONG: Wrong[] = [
  {
    what: "was given to another site",
    change: (answer) => answer,
    origin: ELSEWHERE,
  },
  {
    what: "names two passkeys",
    change: (answer) => ({ ...answer, rawId: "other" }),
  },
  {
    what: "has no readable passkey in it",
    change: (answer) => withAttestation(answer, "AAAA"),
  },
  { what: "did not check who was there", change: unverified },
];

let storageDir: string;
let logFile: string;
let service: AuthService;

beforeEach(async () => {
  storageDir = await mkdtemp(join(tmpdir(), "brains-failed-registrations-"));
  logFile = join(storageDir, "brain.log");
  service = new AuthService({
    storageDir,
    issuer: ORIGIN,
    logger: ConsoleLogger.createFresh({ level: LogLevel.WARN, logFile }),
    getChannelDescriptor: (type): ChannelDescriptor => ({
      type,
      displayName: "Email",
      subjectLabel: "Email address",
    }),
  });
  await service.initialize();
});

afterEach(async () => {
  await service.close();
  await rm(storageDir, { recursive: true, force: true });
});

function tokenOf(setupUrl: string | undefined): string {
  const token = setupUrl && new URL(setupUrl).searchParams.get("token");
  if (!token) throw new Error("expected a setup link");
  return token;
}

/** Opens a setup link, and answers it with a new passkey changed on its way. */
async function register(
  token: string,
  { change, origin = ORIGIN }: Pick<Wrong, "change" | "origin">,
): Promise<Response> {
  const post = (step: string, body: unknown): Promise<Response> =>
    service.handleRequest(
      new Request(
        `${ORIGIN}/webauthn/register/${step}?setup_token=${encodeURIComponent(token)}`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        },
      ),
    );
  const options = optionsSchema.parse(await (await post("options", {})).json());
  return post("verify", change(await createPasskey(options, origin)));
}

const asGiven = (answer: Answer): Answer => answer;

/** It is answered as any failed registration, and written down once. */
async function expectFailed(
  response: Response,
  userId: string | undefined,
): Promise<void> {
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({
    error: "access_denied",
    error_description: "Passkey registration failed",
  });
  const written = (await service.listAuditEvents()).filter(
    ({ action }) => action === FAILED,
  );
  expect(written.map(({ targetId }) => targetId)).toEqual([userId]);
  expect(await readFile(logFile, "utf8")).toContain(
    "Passkey registration refused",
  );
}

describe("an answer to a setup link the WebAuthn library throws on", () => {
  it.each(WRONG)(
    "is a failed registration when it $what, and the link still works",
    async (wrong) => {
      const { userId } = await service.createUser({
        displayName: "Mira Reyes",
        role: "admin",
      });
      const { setupUrl } = await service.startPasskeyRegistrationForUser(
        userId,
        {},
        DELIVERY,
      );
      const token = tokenOf(setupUrl);

      await expectFailed(await register(token, wrong), userId);
      expect((await register(token, { change: asGiven })).status).toBe(200);
    },
  );

  it("is a failed registration on a new brain's first link too", async () => {
    const token = tokenOf(service.getSetupUrl());

    await expectFailed(
      await register(token, { change: asGiven, origin: ELSEWHERE }),
      undefined,
    );
    expect((await register(token, { change: asGiven })).status).toBe(200);
  });
});
