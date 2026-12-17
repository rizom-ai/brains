import { execFile } from "node:child_process";
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { boundServerId } from "@brains/deploy-support";
import { z } from "@brains/utils/zod";
import { handleSchema, userSchema } from "./schema";
import { newPilotServer } from "./new-pilot-server";

const execute = promisify(execFile);
const context = z.object({
  GITHUB_ACTIONS: z.literal("true"),
  GITHUB_EVENT_NAME: z.literal("workflow_dispatch"),
  GITHUB_REF: z.literal("refs/heads/main"),
  GITHUB_RUN_ATTEMPT: z.literal("1"),
  GITHUB_RUN_ID: z.string().regex(/^[1-9]\d*$/),
  GITHUB_REPOSITORY: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
  GITHUB_SHA: z.string().regex(/^[0-9a-f]{40}$/),
  GH_TOKEN: z.string().min(1),
  HCLOUD_PROJECT: z.string().regex(/^[\w.-]{1,63}$/),
  HCLOUD_TOKEN: z.string().min(1),
  HCLOUD_LOCATION: z.string().min(1),
  HCLOUD_SERVER_TYPE: z.string().min(1),
  HCLOUD_SSH_KEY_NAME: z.string().min(1),
  KAMAL_SSH_PRIVATE_KEY: z.string().min(1),
  PROVISION_FIRST_USE: z.literal("allow-fresh-tofu-v1"),
  CONFIRM_PROVISION: z.string(),
});

async function missing(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return false;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return true;
    throw error;
  }
}

// SSH children never inherit provider, registry, app or agent credentials.
async function run(
  cwd: string,
  command: string,
  args: string[],
  timeout = 15_000,
): Promise<string> {
  const result = await execute(command, args, {
    cwd,
    timeout,
    maxBuffer: 65536,
    env: { PATH: process.env["PATH"], LC_ALL: "C", GIT_TERMINAL_PROMPT: "0" },
  }).catch(() => {
    throw new Error(`Provisioning ${command} failed`);
  });
  return result.stdout.trim();
}

async function runnerAddress(dir: string): Promise<string> {
  const [a, b] = await Promise.all(
    ["https://api.ipify.org", "https://checkip.amazonaws.com"].map((url) =>
      run(dir, "curl", [
        "-q",
        "--noproxy",
        "*",
        "-fsS4",
        "--max-time",
        "8",
        url,
      ]),
    ),
  );
  if (!a || a !== b || !z.ipv4().safeParse(a).success)
    throw new Error("Cannot confirm runner IPv4");
  return a;
}

// Scanner output is eligible only inside the create operation. Retry an empty
// observation during boot, never a malformed reply or a failed pinned proof.
export async function proveFirstKey(
  dir: string,
  ip: string,
  remaining: () => number,
): Promise<string> {
  if (!z.ipv4().safeParse(ip).success)
    throw new Error("Invalid provisioning address");
  for (;;) {
    const scan = await execute(
      "ssh-keyscan",
      ["-4", "-T", "5", "-t", "ed25519", ip],
      {
        cwd: dir,
        timeout: Math.min(remaining(), 8000),
        maxBuffer: 8192,
        env: { PATH: process.env["PATH"], LC_ALL: "C" },
      },
    ).catch((error: unknown) => {
      if (
        error instanceof Error &&
        "code" in error &&
        error.code === 1 &&
        "stdout" in error &&
        error.stdout === ""
      )
        return undefined;
      throw new Error("Failed to observe a single first key");
    });
    if (!scan) {
      await Bun.sleep(Math.min(3000, remaining()));
      continue;
    }
    const keys = scan.stdout
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith("#"));
    const line = keys[0];
    if (keys.length !== 1 || !line?.startsWith(`${ip} `))
      throw new Error("Unexpected first key address or count");
    const key = line.slice(ip.length + 1);
    if (!/^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI[A-Za-z0-9+/]{43}$/.test(key))
      throw new Error("Invalid Ed25519 first key");
    await writeFile(join(dir, "known_hosts"), `${line}\n`, {
      flag: "wx",
      mode: 0o600,
    });
    await run(
      dir,
      "ssh",
      [
        "-F",
        "none",
        "-4",
        "-i",
        "./client",
        "-o",
        "IdentitiesOnly=yes",
        "-o",
        "IdentityAgent=none",
        "-o",
        "BatchMode=yes",
        "-o",
        "ForwardAgent=no",
        "-o",
        "StrictHostKeyChecking=yes",
        "-o",
        "UpdateHostKeys=no",
        "-o",
        "HostKeyAlgorithms=ssh-ed25519",
        "-o",
        "UserKnownHostsFile=./known_hosts",
        "-o",
        "GlobalKnownHostsFile=./known_hosts",
        "-o",
        "ConnectTimeout=10",
        `root@${ip}`,
        "true",
      ],
      Math.min(remaining(), 15000),
    );
    remaining();
    return key;
  }
}

export async function provisionPilot(
  root: string,
  handle: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  const parsed = context.safeParse(env);
  const instance = `rover-${handle}`;
  if (
    !parsed.success ||
    !handleSchema.safeParse(handle).success ||
    instance.length > 63 ||
    parsed.data.CONFIRM_PROVISION !== `create:${instance}`
  )
    throw new Error(
      "Expected explicit new-server policy, first dispatch on main and exact creation confirmation",
    );
  const config = parsed.data;
  const path = `deploy/hosts/${instance}.json`;
  const desired = `users/${handle}.yaml`;
  const git = (...args: string[]): Promise<string> => run(root, "git", args);
  const github = async (suffix: string): Promise<unknown> => {
    const response = await fetch(
      `https://api.github.com/repos/${config.GITHUB_REPOSITORY}${suffix}`,
      {
        headers: { Authorization: `Bearer ${config.GH_TOKEN}` },
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!response.ok)
      throw new Error("Cannot verify private deployment repository");
    return response.json();
  };
  const current = async (): Promise<void> => {
    const ref = z.object({
      object: z.object({ sha: z.literal(config.GITHUB_SHA) }),
    });
    if (
      !ref.safeParse(await github("/git/ref/heads/main")).success ||
      (await git("rev-parse", "HEAD")) !== config.GITHUB_SHA ||
      (await git("status", "--porcelain", "--", desired, "deploy/hosts")) ||
      !(await missing(join(root, path))) ||
      !(await missing(join(root, "deploy/ssh-host-key.sha256")))
    )
      throw new Error("Stale main or existing trust; never re-enroll a host");
  };
  const repo = z.object({
    full_name: z.literal(config.GITHUB_REPOSITORY),
    private: z.literal(true),
    default_branch: z.literal("main"),
  });
  if (!repo.safeParse(await github("")).success)
    throw new Error("First-use records require a private pilot repository");
  await current();
  if (
    (await git("rev-parse", "--is-shallow-repository")) !== "false" ||
    (await git(
      "log",
      "--full-history",
      "-1",
      "--format=%H",
      "HEAD",
      "--",
      path,
      "deploy/ssh-host-key.sha256",
    )) ||
    (await git(
      "log",
      "--full-history",
      "--no-renames",
      "--diff-filter=D",
      "-1",
      "--format=%H",
      "HEAD",
      "--",
      desired,
    ))
  )
    throw new Error("Missing history, previous enrollment or retired handle");
  if (
    (await git("ls-files", "--", desired)) !== desired ||
    !(await lstat(join(root, desired))).isFile()
  )
    throw new Error("Missing desired state");
  const user = userSchema.safeParse(
    Bun.YAML.parse(await readFile(join(root, desired), "utf8")),
  );
  if (!user.success || user.data.handle !== handle)
    throw new Error("Invalid desired state");
  for (const parent of ["deploy", "deploy/hosts"]) {
    const location = join(root, parent);
    if (!(await missing(location)) && !(await lstat(location)).isDirectory())
      throw new Error("Unsafe enrollment directory");
  }
  const dir = await mkdtemp(join(tmpdir(), "pilot-ssh-"));
  try {
    const privateKey = config.KAMAL_SSH_PRIVATE_KEY.replace(/\\n/g, "\n")
      .replace(/\r\n/g, "\n")
      .trimEnd();
    await writeFile(join(dir, "client"), `${privateKey}\n`, {
      flag: "wx",
      mode: 0o600,
    });
    const clientKey = (
      await run(dir, "ssh-keygen", ["-y", "-P", "", "-f", "client"])
    )
      .split(" ")
      .slice(0, 2)
      .join(" ");
    const result = await newPilotServer({
      instance,
      runId: config.GITHUB_RUN_ID,
      token: config.HCLOUD_TOKEN,
      runner: await runnerAddress(dir),
      clientKey,
      keyName: config.HCLOUD_SSH_KEY_NAME,
      serverType: config.HCLOUD_SERVER_TYPE,
      location: config.HCLOUD_LOCATION,
      current,
      prove: (ip, remaining) => proveFirstKey(dir, ip, remaining),
    });
    const binding = {
      instance,
      project: config.HCLOUD_PROJECT,
      state: "active",
      method: "provision-tofu",
      approvedBy: `policy:${config.PROVISION_FIRST_USE}`,
      ...result,
    };
    await current();
    if (
      boundServerId(binding, instance, binding.project, "active") !==
        result.serverId ||
      Date.now() >= Date.parse(result.receipt.created) + 300_000
    )
      throw new Error("Invalid or expired first-use evidence");
    await mkdir(join(root, "deploy/hosts"), { recursive: true });
    await writeFile(join(root, path), `${JSON.stringify(binding, null, 2)}\n`, {
      flag: "wx",
      mode: 0o600,
    });
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
}
