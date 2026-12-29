import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import type { KeysDevice, KeysOutcome } from "../src/bot-keys";
import { setUpBotKeys } from "../src/bot-keys-device";
import type { PersonSession } from "../src/person-sign-in";
import { writtenRecoveryKey } from "../src/recovery-key";

/**
 * Against a real homeserver: run `scripts/local-homeserver.ts` and set
 * MATRIX_LIVE_HOMESERVER_URL and MATRIX_LIVE_REGISTRATION_TOKEN (from the
 * homeserver's tuwunel.toml). Skipped otherwise.
 */
const HOMESERVER = process.env["MATRIX_LIVE_HOMESERVER_URL"];
const REGISTRATION_TOKEN = process.env["MATRIX_LIVE_REGISTRATION_TOKEN"];

async function post(
  path: string,
  body: unknown,
): Promise<Record<string, unknown>> {
  const response = await fetch(`${HOMESERVER}/_matrix/client/v3${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return z.record(z.string(), z.unknown()).parse(await response.json());
}

/** A fresh account with no keys, whose devices see to them. */
async function freshAccount(): Promise<
  (keys: {
    recoveryKey: string;
    isHeld?: boolean;
    mayReplace?: boolean;
  }) => Promise<{
    session: PersonSession;
    outcome: KeysOutcome;
    device: KeysDevice;
  }>
> {
  const username = `keys${Date.now()}`;
  const password = crypto.randomUUID();
  const started = await post("/register", { username, password });
  await post("/register", {
    username,
    password,
    inhibit_login: true,
    auth: {
      type: "m.login.registration_token",
      token: REGISTRATION_TOKEN,
      session: started["session"],
    },
  });
  const session = (login: Record<string, unknown>): PersonSession => ({
    userId: String(login["user_id"]),
    accessToken: String(login["access_token"]),
    deviceId: String(login["device_id"]),
  });
  return async (keys) => {
    const signedIn = session(
      await post("/login", {
        type: "m.login.password",
        identifier: { type: "m.id.user", user: username },
        password,
      }),
    );
    const done = await setUpBotKeys({
      homeserverUrl: HOMESERVER ?? "",
      session: signedIn,
      password,
      isHeld: false,
      mayReplace: false,
      ...keys,
    });
    return { session: signedIn, ...done };
  };
}

describe.skipIf(!HOMESERVER || !REGISTRATION_TOKEN)(
  "setUpBotKeys, live",
  () => {
    it("sets up an account without keys, restores them on a new device with the recovery key, and replaces them where asked to", async () => {
      const setUp = await freshAccount();
      const recoveryKey = writtenRecoveryKey();

      const first = await setUp({ recoveryKey });
      expect(first.outcome.status).toBe("created");
      first.device.stop();

      const second = await setUp({ recoveryKey, isHeld: true });
      expect(second.outcome.status).toBe("restored");
      // It holds the cross-signing keys, so it can sign another device.
      await second.device.crossSign(first.session.deviceId);
      second.device.stop();

      const other = { recoveryKey: writtenRecoveryKey() };
      const third = await setUp(other);
      expect(third.outcome.status).toBe("elsewhere");
      third.device.stop();

      // The homeserver asks for the password before it takes other keys.
      const fourth = await setUp({ ...other, mayReplace: true });
      expect(fourth.outcome.status).toBe("created");
      fourth.device.stop();
      const fifth = await setUp({ ...other, isHeld: true });
      expect(fifth.outcome.status).toBe("restored");
      await fifth.device.crossSign(fourth.session.deviceId);
      fifth.device.stop();
    }, 60_000);
  },
);
