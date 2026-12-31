import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openedSecrets } from "../src/account-secrets";
import { PersonDevice } from "../src/devices/person-device";
import { installIndexedDb } from "../src/devices/store/indexed-db";
import { replaceAccountKeys } from "../src/replace-account-keys";
import { writtenRecoveryKey } from "../src/recovery-key";
import type { PersonSession } from "../src/person-sign-in";
import { FakeHomeserver } from "./devices/fake-homeserver";
import { newDevice } from "./devices/people";

const ADA = "@ada:test";
const PASSWORD = "confirms it is Ada";
const factory = installIndexedDb();

let homeserver: FakeHomeserver;
let directory: string;

beforeEach(async () => {
  homeserver = new FakeHomeserver();
  homeserver.setPassword(ADA, PASSWORD);
  directory = await mkdtemp(join(tmpdir(), "account-secrets-"));
});
afterEach(async () => {
  await homeserver.stop();
  await rm(directory, { recursive: true, force: true });
});

const signIn = (): PersonSession => {
  const { matrixUserId: userId, ...session } = homeserver.signIn(ADA);
  return { userId, ...session };
};
const opened = (recoveryKey: string): ReturnType<typeof openedSecrets> =>
  openedSecrets({
    homeserverUrl: homeserver.url,
    session: signIn(),
    recoveryKey,
  });
const replace = (
  recoveryKey: string,
  session: PersonSession = signIn(),
): Promise<void> =>
  replaceAccountKeys({
    homeserverUrl: homeserver.url,
    session,
    recoveryKey,
    confirm: async (uiaSession) => ({
      type: "m.login.password",
      identifier: { type: "m.id.user", user: ADA },
      password: PASSWORD,
      session: uiaSession,
    }),
  });

/** The brain's own device takes the account's keys with this recovery key. */
async function takes(recoveryKey: string): Promise<string> {
  const who = newDevice(homeserver, ADA, recoveryKey);
  const device = await PersonDevice.open({
    ...who,
    storeKey: new Uint8Array(Buffer.from(who.storeKey, "base64")),
    factory,
    store: { path: join(directory, `${who.deviceId}.sqlite`) },
    logger: { warn: (): void => undefined },
  });
  if (device.status !== "running") return device.status;
  await device.device.close();
  return homeserver.isCrossSigned(ADA, who.deviceId) ? "running" : "unsigned";
}

/** Another app of Ada's makes the account's first keys. */
async function madeInAnotherApp(): Promise<string> {
  const theirs = writtenRecoveryKey();
  await replace(theirs);
  return theirs;
}

/** Stop at the nth thing it changes; whether it came that far. */
async function stopAt(recoveryKey: string, count: number): Promise<boolean> {
  let changes = 0;
  const session = signIn();
  const stopped = Promise.withResolvers<true>();
  homeserver.failing = (request): boolean => {
    const isChange =
      !request.startsWith("GET") && !/\/(query|filter)$/.test(request);
    if (isChange) changes += 1;
    if (isChange && changes === count) {
      homeserver.signOut(session.accessToken);
      stopped.resolve(true);
    }
    return false;
  };
  const finished = replace(recoveryKey, session).then(
    () => false,
    () => stopped.promise,
  );
  const isStopped = await Promise.race([finished, stopped.promise]);
  homeserver.failing = undefined;
  return isStopped;
}

describe("the keys another app made for an account", () => {
  it("are opened by their own recovery key and by no other", async () => {
    const theirs = await madeInAnotherApp();
    expect(await opened(theirs)).toEqual({ identity: true, backup: true });
    expect(await opened(writtenRecoveryKey())).toEqual({
      identity: false,
      backup: false,
    });
    expect(await takes(theirs)).toBe("running");
  }, 60_000);

  it("are not opened on an account that has none", async () => {
    expect(await opened(writtenRecoveryKey())).toEqual({
      identity: false,
      backup: false,
    });
  });

  it("are not opened by what is left of an identity that was replaced since", async () => {
    const theirs = await madeInAnotherApp();
    const kept = [
      "m.secret_storage.default_key",
      "m.cross_signing.master",
      "m.cross_signing.self_signing",
      "m.cross_signing.user_signing",
    ].map((type) => ({ type, content: homeserver.accountData(ADA, type) }));
    await replace(writtenRecoveryKey());
    for (const { type, content } of kept)
      homeserver.setAccountData(ADA, type, content);
    expect((await opened(theirs)).identity).toBe(false);
  }, 60_000);

  it("are replaced once the person confirms, and the brain's device takes the new ones", async () => {
    const theirs = await madeInAnotherApp();
    const before = homeserver.identityOf(ADA);
    const ours = writtenRecoveryKey();
    await replace(ours);
    expect(homeserver.identityOf(ADA)).not.toBe(before);
    expect(await opened(ours)).toEqual({ identity: true, backup: true });
    expect((await opened(theirs)).identity).toBe(false);
    expect(await takes(ours)).toBe("running");
  }, 60_000);

  it("are left as they were when the person's confirmation is refused", async () => {
    const theirs = await madeInAnotherApp();
    const before = homeserver.identityOf(ADA);
    const refused = replaceAccountKeys({
      homeserverUrl: homeserver.url,
      session: signIn(),
      recoveryKey: writtenRecoveryKey(),
      confirm: async () => {
        throw new Error("not confirmed");
      },
    });
    await expect(refused).rejects.toThrow("not confirmed");
    expect(homeserver.identityOf(ADA)).toBe(before);
    expect(await opened(theirs)).toEqual({ identity: true, backup: true });
  }, 60_000);

  it("are replaced by a second try, wherever the first one stopped", async () => {
    await madeInAnotherApp();
    // The keys a step ends with are the ones the next step replaces.
    const sweep = async (count: number): Promise<number> => {
      const ours = writtenRecoveryKey();
      if (!(await stopAt(ours, count))) return count;
      await replace(ours);
      expect([count, await opened(ours)]).toEqual([
        count,
        { identity: true, backup: true },
      ]);
      expect([count, await takes(ours)]).toEqual([count, "running"]);
      return sweep(count + 1);
    };
    expect(await sweep(1)).toBeGreaterThan(8);
    // Two devices make their keys in every step, which takes CI seconds.
  }, 240_000);
});
