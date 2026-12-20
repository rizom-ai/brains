import { createTempDir } from "@brains/test-utils";
import { expect, it } from "bun:test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { resolveDeployScriptPath } from "../src";

// Run the actual script with a local provider double. Any unexpected request
// fails the subprocess rather than contacting the network.
const provider = `
globalThis.fetch = async (url, init = {}) => {
 const path = new URL(url).pathname;
 const method = init.method ?? 'GET';
 console.log(method, path);
 const server = { id: 7, status:'running', public_net:{ipv4:{ip:'203.0.113.1'}} };
 if (method === 'GET' && path === '/v1/servers') return Response.json({servers:Array(Number(process.env.MATCHES)).fill(server)});
 if (method === 'POST' && path === '/v1/servers') {
   const spec = JSON.parse(init.body);
   if (spec.labels.brain !== 'example' || spec.user_data) throw Error('unexpected spec');
   return Response.json({server});
 }
 if (path === '/client/v4/ips') return Response.json({success:true,result:{ipv4_cidrs:['192.0.2.0/24'],ipv6_cidrs:['2001:db8::/32']}});
 if (method === 'GET' && path === '/v1/firewalls') return Response.json({firewalls:[]});
 if (method === 'POST' && path === '/v1/firewalls' && JSON.parse(init.body).apply_to[0].server.id === server.id) return Response.json({});
 throw new Error('unexpected provider call');
};`;

it("provisions only a confirmed new handle, reporting its ID without enrolling or deploying it", async () => {
  const cwd = await createTempDir("provision-");
  await writeFile(join(cwd, "provider.ts"), provider);
  const output = join(cwd, "output");
  const pin = join(cwd, "deploy/hosts/example.json");
  const run = (
    matches: number,
    confirmation = "create:example",
  ): { code: number | null; calls: string[] } => {
    const result = Bun.spawnSync(
      [
        process.execPath,
        "--preload",
        join(cwd, "provider.ts"),
        resolveDeployScriptPath("provision-server.ts"),
      ],
      {
        cwd,
        env: {
          PATH: process.env["PATH"],
          GITHUB_OUTPUT: output,
          INSTANCE_NAME: "example",
          MATCHES: String(matches),
          HCLOUD_TOKEN: "fixture",
          HCLOUD_LOCATION: "fixture",
          HCLOUD_SERVER_TYPE: "fixture",
          HCLOUD_SSH_KEY_NAME: "fixture",
          CONFIRM_PROVISION: confirmation,
        },
      },
    );
    return {
      code: result.exitCode,
      calls: result.stdout
        .toString()
        .split("\n")
        .filter((line) => /^(GET|POST|DELETE) /.test(line)),
    };
  };
  expect(run(0, "create:other")).toEqual({ code: 1, calls: [] });
  for (const count of [1, 2])
    expect(run(count)).toEqual({ code: 1, calls: ["GET /v1/servers"] });
  expect(await Bun.file(output).exists()).toBe(false);
  expect(run(0)).toEqual({
    code: 0,
    calls: [
      "GET /v1/servers",
      "POST /v1/servers",
      "GET /client/v4/ips",
      "GET /v1/firewalls",
      "POST /v1/firewalls",
    ],
  });
  expect((await readFile(output, "utf8")).trim()).toBe("server_id=7");
  expect(await Bun.file(pin).exists()).toBe(false);
  await mkdir(join(cwd, "deploy/hosts"), { recursive: true });
  await writeFile(pin, '{"state":"retired"}');
  expect(run(0)).toEqual({ code: 1, calls: [] });
});
