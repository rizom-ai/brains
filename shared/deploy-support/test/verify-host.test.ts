import { createTempDir } from "@brains/test-utils";
import { expect, it } from "bun:test";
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
      if (path === '/client/v4/ips') return Response.json({result:{ipv4_cidrs:['192.0.2.0/24'],ipv6_cidrs:['2001:db8::/32']}});
      if (path === '/v1/firewalls') return Response.json({firewalls:[]});
      throw Error('unexpected request');
    };`,
  );
  await writeFile(
    join(cwd, "ssh"),
    `#!/bin/sh
set -eu
[ "$1" = -F ] && [ -f "$2" ] && [ "$3" = root@203.0.113.1 ] && [ "$4" = true ] || exit 2
echo ssh >> events
if [ "$VERIFY" != yes ]; then echo 'Host key verification failed. private-diagnostic' >&2; exit 255; fi
`,
    { mode: 0o700 },
  );
  const run = (verify: boolean): string => {
    const result = Bun.spawnSync(
      [
        process.execPath,
        "--preload",
        join(cwd, "provider.ts"),
        resolveDeployScriptPath("verify-host.ts"),
        "--refresh-firewall",
      ],
      {
        cwd,
        env: {
          PATH: cwd,
          TMPDIR: cwd,
          HOME: cwd,
          VERIFY: verify ? "yes" : "no",
          GITHUB_OUTPUT: output,
          INSTANCE_NAME: "example",
          HCLOUD_TOKEN: "fixture",
          HCLOUD_PROJECT: "fixture",
          KAMAL_DEPLOY_FILE: config,
        },
      },
    );
    expect(result.exitCode).toBe(verify ? 0 : 1);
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
  run(true);
  expect(await readFile(events, "utf8")).toBe(
    "GET /v1/servers\nssh\nGET /client/v4/ips\nGET /v1/firewalls\nPOST /v1/firewalls\n",
  );
  expect(await readFile(output, "utf8")).toBe("server_ip=203.0.113.1\n");
});
