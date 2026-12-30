import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  PersonDevice,
  type OpenedDevice,
} from "../../src/devices/person-device";
import type { OpenDevice } from "../../src/devices/protocol";
import { installIndexedDb } from "../../src/devices/store/indexed-db";
import { FakeHomeserver } from "./fake-homeserver";
import { newDevice } from "./people";

const factory = installIndexedDb();
const ADA = "@ada:test";
const MARK = "ai.rizom.brain_device";
const DEFAULT_KEY = "m.secret_storage.default_key";
const LEFT_ALONE = "is left as it is";

let homeserver: FakeHomeserver;
let directory: string;

beforeEach(async () => {
  homeserver = new FakeHomeserver();
  directory = await mkdtemp(join(tmpdir(), "store-mark-"));
});

afterEach(async () => {
  await homeserver.stop();
  await rm(directory, { recursive: true, force: true });
});

const store = (): string => join(directory, "ada.sqlite");
const storeExists = (): Promise<boolean> => Bun.file(store()).exists();
const isMark = (request: string): boolean =>
  request.startsWith("PUT") && request.endsWith(MARK);

function open(who: OpenDevice): Promise<OpenedDevice> {
  return PersonDevice.open({
    ...who,
    storeKey: new Uint8Array(Buffer.from(who.storeKey, "base64")),
    factory,
    store: { path: store() },
    logger: { warn: (): void => undefined },
  });
}

/** Open the device and close it again; how the opening ended. */
async function visit(who: OpenDevice): Promise<OpenedDevice["status"]> {
  const opened = await open(who);
  if (opened.status === "running") await opened.device.close();
  return opened.status;
}

/** Ada's device, which ran before: its store and her account agree. */
async function usedBefore(): Promise<OpenDevice> {
  const ada = newDevice(homeserver, ADA);
  expect(await visit(ada)).toBe("running");
  return ada;
}

describe("the mark a device's store and its account agree on", () => {
  it("is known again after its answer was lost and the next try failed", async () => {
    const ada = await usedBefore();

    homeserver.losing = isMark;
    await expect(open(ada)).rejects.toThrow("502");
    homeserver.losing = undefined;
    homeserver.failing = isMark;
    await expect(open(ada)).rejects.toThrow("502");
    homeserver.failing = undefined;

    expect(await visit(ada)).toBe("running");
  });

  it("is known when an earlier one reached the account late", async () => {
    const ada = await usedBefore();
    const before = homeserver.accountData(ADA, MARK);
    expect(await visit(ada)).toBe("running");

    homeserver.setAccountData(ADA, MARK, before);

    expect(await visit(ada)).toBe("running");
  });

  it("is a new one each time the store is opened", async () => {
    const ada = await usedBefore();
    const before = homeserver.accountData(ADA, MARK);

    expect(await visit(ada)).toBe("running");

    expect(homeserver.accountData(ADA, MARK)).not.toEqual(before);
  });
});

describe("a store the account does not tell enough about", () => {
  it.each([
    ["names another device", { device_id: "OTHER", mark: "m" }],
    ["holds no mark any more", undefined],
    ["holds something else", { mark: 7 }],
  ])("is left as it is when the account %s", async (_case, content) => {
    const ada = await usedBefore();
    const agreed = homeserver.accountData(ADA, MARK);
    homeserver.setAccountData(ADA, MARK, content);

    await expect(open(ada)).rejects.toThrow(LEFT_ALONE);
    expect(await storeExists()).toBe(true);

    homeserver.setAccountData(ADA, MARK, agreed);
    expect(await visit(ada)).toBe("running");
  });

  it("is left as it is when a mark is still under way and the account has another", async () => {
    const ada = await usedBefore();
    homeserver.failing = isMark;
    await expect(open(ada)).rejects.toThrow("502");
    homeserver.failing = undefined;
    homeserver.setAccountData(ADA, MARK, {
      device_id: ada.deviceId,
      mark: "of nobody here",
    });

    await expect(open(ada)).rejects.toThrow(LEFT_ALONE);
    expect(await storeExists()).toBe(true);
  });

  it("makes room for a new device once its session is ended", async () => {
    const ada = await usedBefore();
    homeserver.setAccountData(ADA, MARK, { device_id: "OTHER", mark: "m" });
    await expect(open(ada)).rejects.toThrow(LEFT_ALONE);

    homeserver.signOut(ada.accessToken);
    expect(await visit(ada)).toBe("signed-out");

    expect(await visit(newDevice(homeserver, ADA, ada.recoveryKey))).toBe(
      "running",
    );
  });

  it("is left as it is when the account's secrets are not there to look at", async () => {
    const ada = await usedBefore();
    const secrets = homeserver.accountData(ADA, DEFAULT_KEY);
    homeserver.setAccountData(ADA, DEFAULT_KEY);

    await expect(open(ada)).rejects.toThrow(LEFT_ALONE);
    expect(await storeExists()).toBe(true);

    homeserver.setAccountData(ADA, DEFAULT_KEY, secrets);
    expect(await visit(ada)).toBe("running");
  });

  it("goes when the account's secrets are under another key", async () => {
    const ada = await usedBefore();
    homeserver.setAccountData(ADA, DEFAULT_KEY, {});

    expect(await visit(ada)).toBe("elsewhere");
    expect(await storeExists()).toBe(false);
  });
});

describe("a store the crypto library cannot open", () => {
  it("is left as it is, and opens again later", async () => {
    const ada = await usedBefore();
    const other = newDevice(homeserver, "@bob:test").storeKey;

    await expect(open({ ...ada, storeKey: other })).rejects.toThrow(LEFT_ALONE);
    expect(await storeExists()).toBe(true);

    expect(await visit(ada)).toBe("running");
  });

  it("makes room for a new device once its session is ended", async () => {
    const ada = await usedBefore();
    const other = newDevice(homeserver, "@bob:test").storeKey;
    homeserver.signOut(ada.accessToken);

    expect(await visit({ ...ada, storeKey: other })).toBe("signed-out");
  });
});
