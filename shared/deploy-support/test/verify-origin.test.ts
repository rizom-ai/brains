import { createTempDir } from "@brains/test-utils";
import { expect, it } from "bun:test";
import { X509Certificate } from "node:crypto";
import { once } from "node:events";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  createSecureContext,
  createServer,
  type SecureContext,
} from "node:tls";
import { resolveDeployScriptPath } from "../src";

it("authenticates every SNI over the selected SSH transport, never a wildcard or stale leaf", async () => {
  const cwd = await createTempDir("verify-origin-");
  const path = (name: string): string => join(cwd, name);
  const names: [string, string, string] = [
    "a.example.invalid",
    "preview.example.invalid",
    "www.a.example.invalid",
  ];
  const issue = async (
    name: string,
    hosts: string[],
    days = 90,
  ): Promise<{
    options: { cert: Buffer; key: Buffer };
    context: SecureContext;
    pin: string;
  }> => {
    const cert = path(`${name}.crt`);
    const key = path(`${name}.key`);
    const proc = Bun.spawn(
      [
        "openssl",
        "req",
        "-x509",
        "-newkey",
        "ec",
        "-pkeyopt",
        "ec_paramgen_curve:prime256v1",
        "-nodes",
        "-days",
        String(days),
        "-keyout",
        key,
        "-out",
        cert,
        "-subj",
        `/CN=${name}`,
        ...(hosts.length
          ? [
              "-CA",
              path("ca.crt"),
              "-CAkey",
              path("ca.key"),
              "-addext",
              "basicConstraints=CA:FALSE",
              "-addext",
              `subjectAltName=${hosts.map((h) => `DNS:${h}`).join(",")}`,
            ]
          : ["-addext", "basicConstraints=critical,CA:TRUE"]),
      ],
      { cwd, stdout: "ignore", stderr: "ignore" },
    );
    expect(await proc.exited).toBe(0);
    const options = { cert: readFileSync(cert), key: readFileSync(key) };
    return {
      options,
      context: createSecureContext(options),
      pin: new X509Certificate(options.cert).fingerprint256,
    };
  };
  const ca = await issue("ca", []);
  const other = await issue("other", []);
  writeFileSync(
    path("bundle.crt"),
    Buffer.concat([other.options.cert, ca.options.cert]),
  );
  const valid = await issue("valid", [...names].reverse());
  const pair = await issue("pair", names.slice(0, 2));
  const stale = await issue("stale", names);
  const wildcard = await issue("wildcard", ["*.example.invalid"]);
  const extra = await issue("extra", [...names, "other.example.invalid"]);
  const expiring = await issue("expiring", names, 14);
  const seen: string[] = [];
  let selected = valid;
  let staleAlias = false;
  const server = createServer({
    ...stale.options,
    SNICallback(host, done) {
      seen.push(host);
      done(
        null,
        staleAlias && host === names[2] ? stale.context : selected.context,
      );
    },
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("No test origin");
    writeFileSync(
      path("ssh"),
      `#!/bin/sh
set -eu
[ "$#" = 4 ] && [ "$1" = -F ] && [ "$2" = "$HOME/pinned" ] && [ "$3" = deploy@192.0.2.7 ] && [ "$4" = 'exec nc 127.0.0.1 443' ] || exit 1
[ -z "\${HCLOUD_TOKEN:-}\${ORIGIN_LEAF_SHA256:-}" ] || exit 2
exec nc 127.0.0.1 ${address.port}
`,
      { mode: 0o700 },
    );
    const run = async (
      expected: number,
      overrides: Record<string, string> = {},
    ): Promise<void> => {
      const child = Bun.spawn(
        [
          process.execPath,
          "--no-env-file",
          resolveDeployScriptPath("verify-origin.ts"),
        ],
        {
          cwd,
          stdout: "pipe",
          stderr: "pipe",
          env: {
            HOME: cwd,
            PATH: `${cwd}:${process.env["PATH"]}`,
            BRAIN_SSH_CONFIG: path("pinned"),
            SSH_USER: "deploy",
            SERVER_IP: "192.0.2.7",
            HCLOUD_TOKEN: "not-for-ssh",
            BRAIN_DOMAIN: names[0],
            PREVIEW_DOMAIN: names[1],
            WWW_DOMAIN: names[2],
            ORIGIN_CA_FILE: path("ca.crt"),
            ORIGIN_CA_SHA256: ca.pin,
            ORIGIN_LEAF_SHA256: valid.pin,
            ...overrides,
          },
        },
      );
      const [code, output, errors] = await Promise.all([
        child.exited,
        new Response(child.stdout).text(),
        new Response(child.stderr).text(),
      ]);
      expect(code, errors).toBe(expected);
      if (expected === 0) {
        expect(output).toContain("Verified the dedicated origin");
        expect(errors).toBe("");
      } else {
        expect(output).toBe("");
        expect(errors.trim()).toMatch(/^Origin verification failed\. [^\n]+$/);
      }
    };
    await run(0);
    expect(seen.splice(0)).toEqual(names);
    for (const input of [
      { ORIGIN_CA_SHA256: stale.pin },
      { ORIGIN_LEAF_SHA256: "" },
      { BRAIN_DOMAIN: "*.example.invalid" },
      { PREVIEW_DOMAIN: names[0] },
      { SERVER_IP: "example.invalid" },
      { BRAIN_SSH_CONFIG: "" },
    ])
      await run(1, input);
    expect(seen).toEqual([]);
    // The second CA in an input file must never extend the pinned trust set.
    await run(1, {
      ORIGIN_CA_FILE: path("bundle.crt"),
      ORIGIN_CA_SHA256: other.pin,
    });
    expect(seen.splice(0)).toEqual(names.slice(0, 1));
    selected = pair;
    await run(0, { WWW_DOMAIN: "", ORIGIN_LEAF_SHA256: pair.pin });
    expect(seen.splice(0)).toEqual(names.slice(0, 2));
    selected = valid;
    staleAlias = true;
    await run(1);
    expect(seen.splice(0)).toEqual(names);
    staleAlias = false;
    for (const leaf of [wildcard, extra, expiring]) {
      selected = leaf;
      await run(1, { ORIGIN_LEAF_SHA256: leaf.pin });
      expect(seen.splice(0)).toEqual(names.slice(0, 1));
    }
    await run(1, { BRAIN_SSH_CONFIG: path("wrong") });
    expect(seen).toEqual([]);
  } finally {
    server.close();
  }
}, 20000);
