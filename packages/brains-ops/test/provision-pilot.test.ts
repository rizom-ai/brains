import { createTempDir } from "@brains/test-utils";
import { boundServerId } from "@brains/deploy-support";
import { expect, it } from "bun:test";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

const key =
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcH";
const pin = "deploy/hosts/rover-fresh.json";

// Run the real CLI boundary with a local Git history. Replace all network and
// transport calls in this subprocess, never the test runner's environment.
const provider = `
import {appendFileSync,existsSync} from 'node:fs';
const mode=process.env.CASE;
const created=new Date().toISOString();
const labels={brain:'rover-fresh',provision:'35'};
const meta={pagination:{next_page:null}};
const s={id:7,created,name:'rover-fresh',labels,location:{name:'hel1'},server_type:{name:'cpx02'},image:{type:'system',name:'ubuntu-22.04'},status:'off',locked:false,private_net:[],volumes:[],public_net:{ipv4:{id:20,ip:'192.0.2.20'},firewalls:[{id:8,status:'applied'}]}};
const f={id:8,created,name:'rover-fresh-origin',labels,rules:[],applied_to:[]};
const action=(id,command,type='server',target=7)=>({id,command,status:'success',resources:[{type,id:target}]});
let exists=false,installed=false;
globalThis.fetch=async(url,init={})=>{
 const u=new URL(url),path=u.pathname,m=init.method??'GET',b=init.body&&JSON.parse(init.body);
 if(init.redirect!=='error')throw Error('redirects');
 const proven=existsSync('proof');
 if(u.hostname==='api.github.com'){
   if(init.headers.Authorization!=='Bearer gh-fixture')throw Error('wrong token');
   if(path==='/repos/example/pilot')return Response.json({private:mode!=='public',default_branch:'main',full_name:'example/pilot'});
   if(path==='/repos/example/pilot/git/ref/heads/main')return Response.json({object:{sha:mode==='stale'||mode==='moved'&&proven?'other':process.env.GITHUB_SHA}});
 }
 if(u.hostname==='api.cloudflare.com'&&path==='/client/v4/ips'&&!init.headers)return Response.json({success:true,result:{ipv4_cidrs:['192.0.2.0/24'],ipv6_cidrs:['2001:db8::/32']}});
 if(u.hostname!=='api.hetzner.cloud'||init.headers.Authorization!=='Bearer provider-fixture')throw Error('unexpected call');
 appendFileSync('events',m+' '+path+'\\n');
 if(m==='GET'&&path==='/v1/servers'){
  if(exists&&proven&&mode==='replaced')s.id=9;
  if(exists&&proven&&mode==='moved-ip')s.public_net.ipv4.ip='192.0.2.77';
  return Response.json({servers:mode==='existing'||exists?[s]:[],meta});
 }
 if(m==='GET'&&path==='/v1/ssh_keys')return Response.json({ssh_keys:[{id:2,name:'client',public_key:mode==='client'?'wrong':'fixture public'}],meta});
 if(m==='GET'&&path==='/v1/firewalls')return Response.json({firewalls:installed?[f]:[],meta});
 if(m==='POST'&&path==='/v1/firewalls'){
  if(installed||b.name!==f.name||b.labels.provision!=='35'||b.rules.length!==1||b.rules[0].port!=='22'||b.rules[0].source_ips.join()!=='192.0.2.18/32')throw Error('not isolated');
  installed=true;f.rules=b.rules;return Response.json({firewall:f});
 }
 if(m==='POST'&&path==='/v1/servers'){
  if(!installed||exists||b.start_after_create!==false||b.firewalls[0].firewall!==8||b.user_data||b.ssh_keys.join()!=='2'||b.image!=='ubuntu-22.04'||b.labels.provision!=='35')throw Error('unsafe create');
  exists=true;f.applied_to=[{type:'server',server:{id:7}}];
  if(mode==='lost')throw Error('lost create response');
  if(mode==='wrong-rule')f.rules[0].source_ips=['0.0.0.0/0'];
  if(mode==='old')s.created='2001-01-01T00:00:00Z';
  if(mode==='detached')s.public_net.firewalls=[];
  return Response.json({server:s,action:action(17,'create_server','server',mode==='wrong-id'?10:7)});
 }
 if(m==='POST'&&path==='/v1/servers/7/actions/poweron'){
  s.status='running';
  if(mode==='timeout')Date.now=()=>Date.parse(created)+300000;
  return Response.json({action:action(18,'start_server')});
 }
 if(m==='POST'&&path==='/v1/firewalls/8/actions/set_rules'){
  if(!proven||b.rules.length!==4)throw Error('premature rule change');
  if(mode!=='unapplied')f.rules=b.rules;
  return Response.json({actions:[action(19,'set_firewall_rules','firewall',8)]});
 }
 throw Error('unexpected provider call');
};`;

async function fixture(
  mode: string,
): Promise<{ code: number; events: string[]; root: string; output: string }> {
  const root = await createTempDir("pilot-first-");
  const put = (name: string, text: string): Promise<void> =>
    writeFile(join(root, name), text, { mode: 0o700 });
  const exec = promisify(execFile);
  const git = async (...args: string[]): Promise<string> => {
    const result = await exec("git", args, {
      cwd: root,
      env: { PATH: process.env["PATH"], HOME: root },
    });
    return result.stdout.trim();
  };
  await mkdir(join(root, "users"));
  await mkdir(join(root, "deploy/hosts"), { recursive: true });
  await put("users/fresh.yaml", "handle: fresh\ndiscord:\n  enabled: false\n");
  await git("init", "-b", "main");
  await git("config", "user.name", "fixture");
  await git("config", "user.email", "test@example.test");
  await git("add", "users");
  await git("commit", "-m", "desired state");
  if (mode === "pin" || mode === "history") {
    await put(pin, '{"state":"retired"}');
    await git("add", pin);
    await git("commit", "-m", "retire");
    if (mode === "history") {
      await rm(join(root, pin));
      await git("commit", "-am", "remove pin");
    }
  }
  if (mode === "reused") {
    await git("rm", "users/fresh.yaml");
    await git("commit", "-m", "offboard");
    await git("revert", "--no-edit", "HEAD");
  }
  await put("provider.ts", provider);
  await put("events", "");
  const script = (name: string, body: string): Promise<void> =>
    put(
      name,
      `#!/usr/bin/env bash\nset -eu\n[[ -z "\${HCLOUD_TOKEN:-}\${GH_TOKEN:-}\${KAMAL_SSH_PRIVATE_KEY:-}" ]]\n${body}\n`,
    );
  await script("curl", "echo 192.0.2.18");
  await script("ssh-keygen", "echo 'fixture public'");
  await script(
    "ssh-keyscan",
    `echo scan >> '${root}/events'\necho '# banner'\necho '192.0.2.20 ${key}'\n${mode === "duplicate" ? `echo '192.0.2.20 ${key}'` : ""}`,
  );
  await script(
    "ssh",
    `echo proof >> '${root}/events'
[[ "$*" == *StrictHostKeyChecking=yes* && "$*" == *"root@192.0.2.20 true" ]]
[[ "$(<known_hosts)" == '192.0.2.20 ${key}' ]]
${mode === "mismatch" ? "exit 255" : ""}
touch '${root}/proof'`,
  );
  const result = await exec(
    process.execPath,
    [
      "--preload",
      join(root, "provider.ts"),
      join(import.meta.dir, "../src/entrypoint.ts"),
      "user:provision",
      ".",
      "fresh",
    ],
    {
      cwd: root,
      env: {
        PATH: `${root}:${process.env["PATH"]}`,
        HOME: root,
        TMPDIR: root,
        CASE: mode,
        GITHUB_ACTIONS: "true",
        GITHUB_EVENT_NAME: "workflow_dispatch",
        GITHUB_REF: "refs/heads/main",
        GITHUB_REPOSITORY: "example/pilot",
        GITHUB_RUN_ATTEMPT: mode === "rerun" ? "2" : "1",
        GITHUB_RUN_ID: "35",
        GITHUB_SHA: await git("rev-parse", "HEAD"),
        GH_TOKEN: "gh-fixture",
        HCLOUD_TOKEN: "provider-fixture",
        HCLOUD_PROJECT: "pilot",
        HCLOUD_LOCATION: "hel1",
        HCLOUD_SERVER_TYPE: "cpx02",
        HCLOUD_SSH_KEY_NAME: "client",
        KAMAL_SSH_PRIVATE_KEY: "private-fixture",
        PROVISION_FIRST_USE: mode === "policy" ? "" : "allow-fresh-tofu-v1",
        CONFIRM_PROVISION:
          mode === "other" ? "create:rover-other" : "create:rover-fresh",
      },
      timeout: 10000,
    },
  )
    .then(({ stdout, stderr }) => ({ code: 0, output: stdout + stderr }))
    .catch((error: unknown) => {
      if (error instanceof Error && "code" in error && error.code === 1)
        return { code: 1, output: error.message };
      throw error;
    });
  return {
    code: result.code,
    root,
    events: (await readFile(join(root, "events"), "utf8")).trim().split("\n"),
    output: result.output,
  };
}

it("proves one first key under the isolated firewall before writing a receipt-bound pilot pin", async () => {
  const { code, root, events, output } = await fixture("success");
  expect(output).toContain("First-use proof complete");
  expect(code).toBe(0);
  expect(events.filter((e) => !e.startsWith("GET"))).toEqual([
    "POST /v1/firewalls",
    "POST /v1/servers",
    "POST /v1/servers/7/actions/poweron",
    "scan",
    "proof",
    "POST /v1/firewalls/8/actions/set_rules",
  ]);
  const text = await readFile(join(root, pin), "utf8");
  const record = JSON.parse(text);
  expect(boundServerId(record, "rover-fresh", "pilot", "active")).toBe(7);
  expect(record).toMatchObject({
    method: "provision-tofu",
    key,
    receipt: { runId: "35", creationAction: 17, firewallId: 8 },
  });
  expect(text + output).not.toMatch(
    /private-fixture|provider-fixture|gh-fixture/,
  );
  expect(
    boundServerId(
      { ...record, receipt: undefined },
      "rover-fresh",
      "pilot",
      "active",
    ),
  ).toBeUndefined();
  record.receipt.proved = new Date(
    Date.parse(record.receipt.created) + 300000,
  ).toISOString();
  expect(
    boundServerId(record, "rover-fresh", "pilot", "active"),
  ).toBeUndefined();
});

it.each([
  "other",
  "policy",
  "rerun",
  "public",
  "pin",
  "history",
  "reused",
  "stale",
  "client",
  "existing",
  "lost",
  "wrong-rule",
  "detached",
  "old",
  "wrong-id",
  "timeout",
  "duplicate",
  "mismatch",
  "moved",
  "replaced",
  "moved-ip",
  "unapplied",
])(
  "quarantines %s without fallback, automatic deletion or replacement",
  async (mode) => {
    const { root, code, events, output } = await fixture(mode);
    expect(code).toBe(1);
    expect(output).not.toMatch(/private-fixture|provider-fixture|gh-fixture/);
    if (mode === "pin")
      expect(await readFile(join(root, pin), "utf8")).toBe(
        '{"state":"retired"}',
      );
    else expect(existsSync(join(root, pin))).toBe(false);
    expect(events.some((e) => e.startsWith("DELETE"))).toBe(false);
    const cases = [
      "other",
      "policy",
      "rerun",
      "public",
      "pin",
      "history",
      "reused",
      "stale",
      "client",
      "existing",
    ];
    expect(events.filter((e) => e === "POST /v1/servers")).toHaveLength(
      cases.includes(mode) ? 0 : 1,
    );
    if (cases.includes(mode))
      expect(events.some((e) => e.startsWith("POST"))).toBe(false);
    expect(events.filter((e) => e === "scan")).toHaveLength(
      [
        "duplicate",
        "mismatch",
        "moved",
        "replaced",
        "moved-ip",
        "unapplied",
      ].includes(mode)
        ? 1
        : 0,
    );
    expect(events.filter((e) => e === "proof")).toHaveLength(
      ["mismatch", "moved", "replaced", "moved-ip", "unapplied"].includes(mode)
        ? 1
        : 0,
    );
    expect(events.some((e) => e.endsWith("set_rules"))).toBe(
      mode === "unapplied",
    );
  },
);
