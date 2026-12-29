import { describe, expect, it } from "bun:test";
import { RetryScope } from "@brains/utils/retry-backoff";
import { signInBot } from "../src/bot-sign-in";

const SESSION = {
  user_id: "@_brain:brain.example.com",
  access_token: "t",
  device_id: "brain-keys-1",
};
const limited = (): Response =>
  Response.json(
    { errcode: "M_LIMIT_EXCEEDED", retry_after_ms: 1 },
    { status: 429 },
  );

/** Signs in at a homeserver that gives these answers, one after another. */
async function signIn(answers: (() => Response)[]): Promise<{
  session: Awaited<ReturnType<typeof signInBot>>;
  asked: unknown[];
}> {
  const asked: unknown[] = [];
  const left = [...answers];
  const session = await signInBot({
    homeserverUrl: "http://homeserver.internal:8008/",
    password: "bot-password",
    deviceId: "brain-keys-1",
    deviceName: "your brain's keys",
    retries: new RetryScope({
      firstDelayMs: 1,
      maxDelayMs: 2,
      logger: { warn: (): void => undefined, error: (): void => undefined },
    }),
    fetch: async (input, init) => {
      asked.push({ url: input, body: JSON.parse(String(init?.body)) });
      const answer = left.shift();
      if (!answer) throw new Error("Asked once too often");
      return answer();
    },
  });
  return { session, asked };
}

describe("signInBot", () => {
  it("keeps trying while the homeserver limits it, is away or fails", async () => {
    const { session, asked } = await signIn([
      limited,
      limited,
      limited,
      (): Response => {
        throw new TypeError("connection refused");
      },
      (): Response => new Response("starting", { status: 503 }),
      (): Response => new Response("busy", { status: 429 }),
      (): Response => Response.json(SESSION),
    ]);

    expect(session).toEqual({
      userId: "@_brain:brain.example.com",
      accessToken: "t",
      deviceId: "brain-keys-1",
    });
    expect(asked).toHaveLength(7);
    expect(asked[6]).toEqual({
      url: "http://homeserver.internal:8008/_matrix/client/v3/login",
      body: {
        type: "m.login.password",
        identifier: { type: "m.id.user", user: "_brain" },
        password: "bot-password",
        device_id: "brain-keys-1",
        initial_device_display_name: "your brain's keys",
      },
    });
  });

  it("does not repeat a password the homeserver refused", async () => {
    const forbidden = (): Response =>
      Response.json({ errcode: "M_FORBIDDEN" }, { status: 403 });
    await expect(signIn([limited, forbidden])).rejects.toThrow(
      "Matrix bot login failed: 403",
    );
  });
});
