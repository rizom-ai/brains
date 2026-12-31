import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "@brains/utils/zod";
import { ensureHomeserverConfig } from "../src/homeserver-secrets";
import { signOutRestoredHomeserver } from "../src/restore";

const dirs: string[] = [];
const SITE = {
  serverName: "brain.example.com",
  publicBaseUrl: "https://brain.example.com",
};
const admin = z.object({
  global: z.object({
    admin: z.object({
      execute: z.array(z.string()),
      signal_execute: z.array(z.string()).optional(),
    }),
  }),
});

async function dataDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "brains-matrix-restore-"));
  dirs.push(dir);
  return dir;
}
const read = (dir: string): Promise<string> =>
  readFile(join(dir, "tuwunel.toml"), "utf8");

afterEach(async () => {
  await Promise.all(
    dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("a homeserver put back from a recovery point", () => {
  it("clears old sign-ins and one-time keys as it first starts, and only then", async () => {
    const dir = await dataDir();
    const { secrets } = await ensureHomeserverConfig({ dataDir: dir, ...SITE });
    const original = await read(dir);

    await signOutRestoredHomeserver(dir);

    const { execute, signal_execute } = admin.parse(
      Bun.TOML.parse(await read(dir)),
    ).global.admin;
    expect(execute).toEqual([
      "query raw clear onetimekeyid4225_otk --confirm",
      "query raw clear token_userdeviceid --confirm",
      "query raw clear userdeviceid_token --confirm",
    ]);
    // The predeploy backup still needs its signal.
    expect(signal_execute).toEqual(["server backup-database"]);
    expect((await stat(join(dir, "tuwunel.toml"))).mode & 0o777).toBe(0o600);

    // The brain writes its own configuration again when it starts.
    expect(await ensureHomeserverConfig({ dataDir: dir, ...SITE })).toEqual({
      secrets,
      changed: true,
    });
    expect(await read(dir)).toBe(original);
  });

  it("reaches a configuration without an admin section", async () => {
    const dir = await dataDir();
    await ensureHomeserverConfig({ dataDir: dir, ...SITE });
    const older = (await read(dir)).replace(
      /\[global\.admin\]\nsignal_execute = .*\n/,
      "",
    );
    await writeFile(join(dir, "tuwunel.toml"), older);

    await signOutRestoredHomeserver(dir);

    expect(
      admin.parse(Bun.TOML.parse(await read(dir))).global.admin.execute,
    ).toHaveLength(3);
  });

  it("refuses a directory without the secrets its database needs", async () => {
    const dir = await dataDir();
    await expect(signOutRestoredHomeserver(dir)).rejects.toThrow(
      "tuwunel.toml",
    );
  });
});
