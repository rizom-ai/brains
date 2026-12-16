import { describe, expect, it } from "bun:test";
import { createTempDir } from "@brains/test-utils";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  prepareDeployHost,
  type DeployHostOptions,
} from "../src/host-identity";

const key =
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcH";
const previousKey = key.slice(0, -1) + "A";
const pin = {
  instance: "rover-sample",
  serverId: 10,
  project: "sample",
  key,
  state: "active",
  method: "verified",
  approvedBy: "operator",
};
const server = {
  id: 10,
  labels: { brain: pin.instance },
  status: "running",
  public_net: { ipv4: { ip: "203.0.113.5" } },
};

async function fixture(
  record: unknown,
  servers: unknown[] = [server],
): Promise<DeployHostOptions> {
  const rootDir = await createTempDir("host-identity-");
  await mkdir(join(rootDir, "deploy/hosts"), { recursive: true });
  if (record !== undefined)
    await writeFile(
      join(rootDir, "deploy/hosts/rover-sample.json"),
      JSON.stringify(record),
    );
  return {
    rootDir,
    directory: rootDir,
    instanceName: pin.instance,
    project: pin.project,
    identityFile: join(rootDir, "client"),
    token: "test",
    fetchImpl: async (url, init): Promise<Response> => {
      expect(url).toBe(
        "https://api.hetzner.cloud/v1/servers?label_selector=brain%3Drover-sample",
      );
      expect(init.redirect).toBe("error");
      return Response.json({ servers });
    },
  };
}

describe("deployment host identity", () => {
  it("rejects absent, ambiguous, inactive, substituted or malformed enrollment before contacting the provider", async () => {
    for (const record of [
      undefined,
      [pin, pin],
      { ...pin, state: "pending" },
      { ...pin, state: "revoked" },
      { ...pin, state: "retired" },
      { ...pin, instance: "rover-another" },
      { ...pin, project: "elsewhere" },
      { ...pin, key: key + "\n* " + key },
      { ...pin, key: "ssh-ed25519 invalid" },
    ]) {
      const options = await fixture(record);
      let called = false;
      options.fetchImpl = async (): Promise<Response> => {
        called = true;
        return Response.json({ servers: [server] });
      };
      const rejected = await prepareDeployHost(options).then(
        () => false,
        () => true,
      );
      expect(rejected).toBe(true);
      expect(called).toBe(false);
    }
  });
  it("requires the exact private record, with no fallback to public or malformed pins", async () => {
    const nonce = "ae".repeat(32);
    const secret = JSON.stringify({ nonce, binding: pin });
    const commit = (text: string): { sha256: string } => ({
      sha256: createHash("sha256").update(text).digest("hex"),
    });
    const invalid = [
      "{private-marker",
      JSON.stringify({ binding: pin }),
      JSON.stringify({ nonce, binding: { ...pin, state: "revoked" } }),
      JSON.stringify({ nonce, binding: { ...pin, project: "other" } }),
    ];
    for (const options of [
      await fixture(commit(secret)),
      { ...(await fixture(pin)), privateEnrollment: secret },
      { ...(await fixture(commit(secret))), privateEnrollment: secret + " " },
      {
        ...(await fixture({ ...commit(secret), ...pin })),
        privateEnrollment: secret,
      },
      ...(await Promise.all(
        invalid.map(async (text) => ({
          ...(await fixture(commit(text))),
          privateEnrollment: text,
        })),
      )),
    ]) {
      let requests = 0;
      const error: unknown = await prepareDeployHost({
        ...options,
        fetchImpl: async (): Promise<Response> => {
          requests++;
          return Response.json({ servers: [server] });
        },
      }).catch((reason: unknown) => reason);
      expect(error).toBeInstanceOf(Error);
      expect(String(error)).not.toContain("private-marker");
      expect(requests).toBe(0);
    }
    const options = await fixture(commit(secret));
    await writeFile(
      join(options.rootDir, "deploy/ssh-host-key.sha256"),
      "SHA256:other\n",
    );
    const conflict: unknown = await prepareDeployHost({
      ...options,
      privateEnrollment: secret,
    }).catch((reason: unknown) => reason);
    expect(conflict).toBeInstanceOf(Error);
    expect(String(conflict)).toContain("fingerprint");
  });
  it("keeps a standalone fingerprint authoritative over an enrollment or overlap", async () => {
    const fingerprint = createHash("sha256")
      .update(Buffer.from(key.slice(12), "base64"))
      .digest("base64")
      .slice(0, 43);
    for (const record of [
      pin,
      { ...pin, key: previousKey },
      {
        ...pin,
        previous: { key: previousKey, expiresAt: "2099-01-01T00:00:00Z" },
      },
    ]) {
      const options = await fixture(record);
      await writeFile(
        join(options.rootDir, "deploy/ssh-host-key.sha256"),
        `SHA256:${fingerprint}\n`,
      );
      const result = await prepareDeployHost(options).catch(
        (error: unknown) => error,
      );
      if (record === pin)
        expect(result).toMatchObject({ serverId: pin.serverId });
      else expect(result).toBeInstanceOf(Error);
    }
  });
  it("requires exactly one matching running machine, not a familiar IP", async () => {
    for (const machines of [
      [],
      [server, server],
      [{ ...server, id: 99 }],
      [{ ...server, labels: { brain: "elsewhere" } }],
      [{ ...server, status: "off" }],
      [{ ...server, public_net: { ipv4: { ip: "*" } } }],
    ]) {
      const options = await fixture(pin, machines);
      const rejected = await prepareDeployHost(options).then(
        () => false,
        () => true,
      );
      expect(rejected).toBe(true);
      expect(await Bun.file(join(options.directory, "config")).exists()).toBe(
        false,
      );
    }
  });
  it("pins the same machine after an IP move and isolates both trust stores", async () => {
    const options = await fixture(pin, [
      { ...server, public_net: { ipv4: { ip: "203.0.113.9" } } },
    ]);
    const target = await prepareDeployHost(options);
    const hosts = join(options.directory, "known_hosts");
    expect(await readFile(hosts, "utf8")).toBe(`203.0.113.9 ${key}\n`);
    const config = await readFile(target.configPath, "utf8");
    expect(config).toContain("StrictHostKeyChecking yes");
    expect(config).toContain(`UserKnownHostsFile ${hosts}`);
    expect(config).toContain(`GlobalKnownHostsFile ${hosts}`);
    expect(config).toContain("UpdateHostKeys no");
    expect(config).toContain("ProxyCommand bash ");
  });
  it("includes the old key only during its approved overlap", async () => {
    for (const live of [true, false]) {
      const expiresAt = new Date(
        Date.now() + (live ? 60000 : -60000),
      ).toISOString();
      const options = await fixture({
        ...pin,
        previous: { key: previousKey, expiresAt },
      });
      await prepareDeployHost(options);
      const hosts = await readFile(
        join(options.directory, "known_hosts"),
        "utf8",
      );
      expect(hosts.includes(previousKey)).toBe(live);
      expect(hosts).toContain(key);
    }
  });
  it.each(["plain", "private"])(
    "refuses stale %s trust on the next connection even with a cached main ref",
    async (mode) => {
      const privateEnrollment = JSON.stringify({
        nonce: "4e".repeat(32),
        binding: pin,
      });
      const options = await fixture(
        mode === "private"
          ? {
              sha256: createHash("sha256")
                .update(privateEnrollment)
                .digest("hex"),
            }
          : pin,
      );
      if (mode === "private") options.privateEnrollment = privateEnrollment;
      const cwd = options.rootDir;
      const git = (...args: string[]): void => {
        const result = Bun.spawnSync(
          [
            "git",
            "-c",
            "user.name=Fixture",
            "-c",
            "user.email=test@example.org",
            "-c",
            "commit.gpgSign=false",
            "-c",
            "core.hooksPath=/dev/null",
            ...args,
          ],
          { cwd },
        );
        expect(result.exitCode).toBe(0);
      };
      // Local-only origin. The fake transport records whether the guard admitted a connection.
      git("init", "-b", "main");
      git("add", "deploy");
      git("commit", "-m", "enrolled");
      git("remote", "add", "origin", cwd);
      await writeFile(join(cwd, "nc"), "#!/bin/sh\necho connected\n", {
        mode: 0o700,
      });
      await prepareDeployHost(options);
      const guard = await readFile(join(cwd, "connect"), "utf8");
      expect(guard).not.toContain(privateEnrollment);
      expect(guard).not.toContain(pin.key);
      const connect = (): string =>
        Bun.spawnSync(["bash", join(cwd, "connect")], {
          cwd,
          env: { PATH: `${cwd}:${process.env["PATH"]}` },
        })
          .stdout.toString()
          .trim();
      expect(connect()).toBe("connected");
      await writeFile(
        join(cwd, "deploy/hosts/rover-sample.json"),
        JSON.stringify({ ...pin, state: "revoked" }),
      );
      git("commit", "-am", "revoke");
      expect(connect()).toBe("");
      git("remote", "set-url", "origin", join(cwd, "absent"));
      expect(connect()).toBe("");
    },
  );
});
