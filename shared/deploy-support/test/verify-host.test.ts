import { createTempDir } from "@brains/test-utils";
import { expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  renderKamalDeploy,
  renderPreDeployHook,
  resolveDeployScriptPath,
} from "../src";

it("checks upgraded Kamal files and verifies SSH before publishing the IP or touching the firewall", async () => {
  const cwd = await createTempDir("verify-host-");
  const output = join(cwd, "output");
  const events = join(cwd, "events");
  const config = join(cwd, "deploy.yml");
  const hook = join(cwd, ".kamal/hooks/pre-deploy");
  await mkdir(join(cwd, "deploy/hosts"), { recursive: true });
  await mkdir(join(cwd, ".kamal/hooks"), { recursive: true });
  await writeFile(
    join(cwd, "deploy/hosts/example.json"),
    JSON.stringify({
      instance: "example",
      serverId: 7,
      state: "active",
      key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcH",
      project: "fixture",
      method: "verified",
      approvedBy: "fixture",
    }),
  );
  await writeFile(
    join(cwd, "provider.ts"),
    `import {appendFileSync} from 'node:fs';
    globalThis.fetch = async (url,init = {}) => {
      const path = new URL(url).pathname;
      appendFileSync('events', (init.method ?? 'GET')+' '+path+'\\n');
      if (path === '/v1/servers') return Response.json({servers:[{id:7,status:'running',labels:{brain:'example'},public_net:{ipv4:{ip:'203.0.113.1'}}}]});
      if (path === '/client/v4/ips') return Response.json({success:true,result:{ipv4_cidrs:['192.0.2.0/24'],ipv6_cidrs:['2001:db8::/32']}});
      if (path === '/v1/firewalls') return Response.json({firewalls:[]});
      throw Error('unexpected request');
    };`,
  );
  await writeFile(
    join(cwd, "ssh"),
    `#!/bin/sh
set -eu
[ "$1" = -F ] && [ -f "$2" ] && [ "$3" = root@203.0.113.1 ] && [ "$4" = true ] || exit 2
[ -z "\${DEPLOY_HOST_ENROLLMENT:-}" ] || exit 3
echo ssh >> events
if [ "$VERIFY" = refused-once ]; then [ -f refused ] && exit 0; : > refused; echo "ssh: connect to host 203.0.113.1 port 22: Connection refused" >&2; exit 255; fi
if [ "$VERIFY" != yes ]; then echo 'Host key verification failed. private-diagnostic' >&2; exit 255; fi
`,
    { mode: 0o700 },
  );
  const run = (
    verify: boolean | "refused-once",
    privateRecord?: string,
    args = [privateRecord ? "--check-kamal" : "--refresh-firewall"],
    expectedExit = verify ? 0 : 1,
  ): string => {
    const result = Bun.spawnSync(
      [
        process.execPath,
        "--preload",
        join(cwd, "provider.ts"),
        resolveDeployScriptPath("verify-host.ts"),
        ...args,
      ],
      {
        cwd,
        env: {
          PATH: cwd,
          TMPDIR: cwd,
          HOME: cwd,
          VERIFY: verify === true ? "yes" : verify || "no",
          GITHUB_OUTPUT: output,
          INSTANCE_NAME: "example",
          HCLOUD_TOKEN: "fixture",
          HCLOUD_PROJECT: "fixture",
          KAMAL_DEPLOY_FILE: config,
          ...(privateRecord
            ? { DEPLOY_HOST_ENROLLMENT: privateRecord, GITHUB_ACTIONS: "true" }
            : {}),
        },
      },
    );
    expect(result.exitCode).toBe(expectedExit);
    if (privateRecord && verify) {
      expect(result.stdout.toString()).toContain("::add-mask::203.0.113.1");
      expect(result.stdout.toString()).toContain("::add-mask::7");
      expect(result.stdout.toString()).not.toContain(privateRecord);
    }
    return result.stderr.toString();
  };
  await writeFile(config, "service: example\n");
  await writeFile(hook, renderPreDeployHook());
  expect(run(false)).toContain("Review the Kamal configuration");
  await writeFile(config, renderKamalDeploy({ serviceName: "brain" }));
  await writeFile(hook, "scp brain.yaml server:/opt/brain.yaml");
  expect(run(false)).toContain("Review the Kamal configuration");
  expect(await Bun.file(events).exists()).toBe(false);
  await writeFile(hook, renderPreDeployHook());
  const refusal = run(false);
  expect(refusal).toContain("SSH verification failed for server 7");
  expect(refusal).not.toContain("private-diagnostic");
  expect(await Bun.file(output).exists()).toBe(false);
  expect(await readFile(events, "utf8")).toBe("GET /v1/servers\nssh\n");
  await writeFile(events, "");
  expect(
    run(true, undefined, ["--check-firewall", "--refresh-firewall"], 1),
  ).toContain("single deployment verification mode");
  expect(await readFile(events, "utf8")).toBe("");
  expect(run(true, undefined, ["--check-firewall"], 1)).toContain(
    "dedicated origin firewall",
  );
  expect(await readFile(events, "utf8")).toBe(
    "GET /v1/servers\nssh\nGET /client/v4/ips\nGET /v1/firewalls\n",
  );
  expect(await Bun.file(output).exists()).toBe(false);
  await writeFile(events, "");
  run(true);
  expect(await readFile(events, "utf8")).toBe(
    "GET /v1/servers\nssh\nGET /client/v4/ips\nGET /v1/firewalls\nPOST /v1/firewalls\n",
  );
  expect(await readFile(output, "utf8")).toBe("server_ip=203.0.113.1\n");
  const path = join(cwd, "deploy/hosts/example.json");
  const binding: unknown = JSON.parse(await readFile(path, "utf8"));
  const secret = JSON.stringify({ nonce: "ac".repeat(32), binding });
  await writeFile(
    path,
    JSON.stringify({
      sha256: createHash("sha256").update(secret).digest("hex"),
    }),
  );
  await writeFile(events, "");
  await writeFile(hook, "scp brain.yaml server:/opt/brain.yaml");
  expect(run(false, secret)).toContain("Review the Kamal configuration");
  await writeFile(hook, renderPreDeployHook());
  run(true, secret);
  expect(await readFile(events, "utf8")).toBe("GET /v1/servers\nssh\n");
  // Only a refused connection before any host key is offered is retried.
  await writeFile(events, "");
  run("refused-once", secret);
  expect(await readFile(events, "utf8")).toBe("GET /v1/servers\nssh\nssh\n");
}, 20_000);
