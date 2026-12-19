import { mkdtemp } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import {
  prepareDeployHost,
  requireEnv,
  writeGitHubEnv,
  writeGitHubOutput,
} from "./helpers";
import { checkOriginFirewall, ensureOriginFirewall } from "./origin-firewall";

const [mode, ...extra] = process.argv.slice(2);
if (
  extra.length ||
  (mode !== undefined &&
    !["--refresh-firewall", "--check-firewall", "--check-kamal"].includes(mode))
)
  throw new Error("Expected a single deployment verification mode");

// An upgrade can preserve operator-customized files. Never let Kamal or its
// upload hook silently fall back to the runner's default trust store.
if (mode) {
  const config: unknown = Bun.YAML.parse(
    await Bun.file(requireEnv("KAMAL_DEPLOY_FILE")).text(),
  );
  const ssh =
    config && typeof config === "object" && "ssh" in config
      ? config.ssh
      : undefined;
  const hook = await Bun.file(".kamal/hooks/pre-deploy").text();
  if (
    !ssh ||
    typeof ssh !== "object" ||
    !("config" in ssh) ||
    !Array.isArray(ssh.config) ||
    ssh.config.length !== 1 ||
    ssh.config[0] !== "<%= ENV.fetch('BRAIN_SSH_CONFIG') %>" ||
    !/^\s*scp -F "\$\{BRAIN_SSH_CONFIG:\?/m.test(hook) ||
    /StrictHostKeyChecking[= ]no|KnownHostsFile[= ]\/dev\/null|ssh-keyscan/i.test(
      hook,
    )
  )
    throw new Error(
      "Review the Kamal configuration and pre-deploy hook. Both must use the verified SSH configuration.",
    );
}

const instanceName = requireEnv("INSTANCE_NAME");
const token = requireEnv("HCLOUD_TOKEN");
const privateEnrollment = process.env["DEPLOY_HOST_ENROLLMENT"];
delete process.env["DEPLOY_HOST_ENROLLMENT"];
const target = await prepareDeployHost({
  instanceName,
  ...(privateEnrollment !== undefined ? { privateEnrollment } : {}),
  token,
  project: requireEnv("HCLOUD_PROJECT"),
  rootDir: process.cwd(),
  directory: await mkdtemp(join(tmpdir(), "brain-deploy-")),
  identityFile: join(homedir(), ".ssh", "id_ed25519"),
});
if (
  privateEnrollment !== undefined &&
  process.env["GITHUB_ACTIONS"] === "true"
) {
  console.log(`::add-mask::${target.serverId}`);
  console.log(`::add-mask::${target.serverIp}`);
}
const user = process.env["SSH_USER"] ?? "root";
if (!/^[a-z_][a-z0-9_-]*$/.test(user))
  throw new Error("Invalid deployment user");

// Nothing mutates the server, its firewall or DNS until authentication succeeds.
async function authenticate(attempt: number): Promise<void> {
  const check = Bun.spawn(
    ["ssh", "-F", target.configPath, `${user}@${target.serverIp}`, "true"],
    {
      stdin: "ignore",
      stdout: "ignore",
      stderr: "pipe",
      env: { ...process.env, LC_ALL: "C" },
    },
  );
  const errors = await new Response(check.stderr).text();
  if ((await check.exited) === 0) return;
  // Only retry failures before a host has offered a key. A verification or
  // authorization error must never be retried as a readiness failure.
  if (
    attempt < 3 &&
    /^(?:nc: .*: |ssh: connect to host [^ ]+ port 22: )(?:Connection refused|Connection timed out|No route to host)\r?$/m.test(
      errors,
    ) &&
    !/host key|fingerprint|identification has changed/i.test(errors)
  ) {
    await Bun.sleep(5000);
    return authenticate(attempt + 1);
  }
  const offered = errors.match(/SHA256:[A-Za-z0-9+/]{43}/)?.[0];
  throw new Error(
    `SSH verification failed for server ${target.serverId}${offered ? ` (${offered})` : ""}. Check enrollment and connectivity.`,
  );
}
await authenticate(1);
const firewall = { token, instanceName, serverId: target.serverId };
if (mode === "--check-firewall") {
  await checkOriginFirewall({ ...firewall, serverIp: target.serverIp });
} else if (mode === "--refresh-firewall") {
  await ensureOriginFirewall(firewall);
}
writeGitHubEnv("BRAIN_SSH_CONFIG", target.configPath);
writeGitHubEnv("SERVER_IP", target.serverIp);
writeGitHubOutput("server_ip", target.serverIp);
