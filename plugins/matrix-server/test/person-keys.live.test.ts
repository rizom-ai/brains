import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { setUpPersonKeys } from "../src/person-keys";
import type { PersonSession } from "../src/person-sign-in";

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

/** A fresh account with no keys, and a second device on it. */
async function freshAccount(): Promise<{
  first: PersonSession;
  second: () => Promise<PersonSession>;
}> {
  const username = `keys${Date.now()}`;
  const password = crypto.randomUUID();
  const started = await post("/register", { username, password });
  const registered = await post("/register", {
    username,
    password,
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
  return {
    first: session(registered),
    second: async () =>
      session(
        await post("/login", {
          type: "m.login.password",
          identifier: { type: "m.id.user", user: username },
          password,
        }),
      ),
  };
}

describe.skipIf(!HOMESERVER || !REGISTRATION_TOKEN)(
  "setUpPersonKeys, live",
  () => {
    it("sets up an account without keys, then restores them on a new device with the recovery key", async () => {
      const account = await freshAccount();

      const first = await setUpPersonKeys({
        homeserverUrl: HOMESERVER ?? "",
        session: account.first,
      });
      expect(first.outcome.status).toBe("created");
      const recoveryKey =
        first.outcome.status === "created" ? first.outcome.recoveryKey : "";
      expect(recoveryKey.split(" ")).toHaveLength(12);
      const firstCrypto = first.device.client.getCrypto();
      expect(await firstCrypto?.isCrossSigningReady()).toBe(true);
      expect(await firstCrypto?.isSecretStorageReady()).toBe(true);
      expect(await firstCrypto?.getActiveSessionBackupVersion()).not.toBeNull();
      first.device.stop();

      const second = await setUpPersonKeys({
        homeserverUrl: HOMESERVER ?? "",
        session: await account.second(),
        recoveryKey,
      });
      expect(second.outcome.status).toBe("restored");
      expect(
        await second.device.client.getCrypto()?.isCrossSigningReady(),
      ).toBe(true);
      second.device.stop();

      const third = await setUpPersonKeys({
        homeserverUrl: HOMESERVER ?? "",
        session: await account.second(),
      });
      expect(third.outcome.status).toBe("elsewhere");
      third.device.stop();
    }, 60_000);
  },
);
