import { requireEnv } from "./helpers";
import { BRAIN_WATCHDOG_LABEL_FILTER } from "./install-health-watchdog";
import { BRAIN_VOLUME_ROOT } from "./prepare-brain-volume";

const SCRIPT_PATH = "/usr/local/sbin/brains-nightly-backup";
const SERVICE_PATH = "/etc/systemd/system/brains-nightly-backup.service";
const TIMER_PATH = "/etc/systemd/system/brains-nightly-backup.timer";
const CONFIG_DIR = "/etc/brains-nightly-backup";

/**
 * One encrypted recovery point a night, stored off the server.
 *
 * - Runs the brain's own image, so the point matches the running version. The
 *   capture has no network; only the upload does.
 * - `--no-healthcheck`: the image's health check would report a long upload as
 *   unhealthy, and the watchdog would restart it.
 * - A retry uploads the point the failed run captured, not a new one.
 * - The server keeps the newest point, and up to three while uploads fail.
 */
export const nightlyBackupScript: string = `#!/usr/bin/env bash
set -euo pipefail
umask 077

volume="\${BRAIN_BACKUP_VOLUME:-${BRAIN_VOLUME_ROOT}}"
config="\${BRAIN_BACKUP_CONFIG:-${CONFIG_DIR}}"
state="\${BRAIN_BACKUP_STATE:-/var/lib/brains-nightly-backup}"
lock_path="\${BRAIN_BACKUP_LOCK:-/run/brains-nightly-backup.lock}"
brain="$volume/brain"
store="$volume/points"

exec 9>"$lock_path"
flock -n 9 || { echo "nightly backup: another one is running"; exit 0; }

fail() {
  echo "nightly backup: $1" >&2
  exit 1
}
[ -d "$brain" ] || fail "$brain is missing"
mkdir -p "$store" "$state"

# What a killed run leaves: its containers, and unencrypted copies.
docker rm --force brains-nightly-capture brains-nightly-upload >/dev/null 2>&1 || true
find "$volume" "$store" -mindepth 1 -maxdepth 1 -name '.brain-stage-*' -mmin +1440 -exec rm -rf {} +

# Newest first.
points() {
  ls -1t "$store" | grep -E '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' || true
}
drop_after() {
  points | tail -n "+$(($1 + 1))" | while read -r id; do rm -rf "\${store:?}/$id"; done
}

container="$(docker ps --filter label=${BRAIN_WATCHDOG_LABEL_FILTER} --filter label=role=web --format '{{.ID}}' | awk 'NR == 1')"
[ -n "$container" ] || fail "no running brain"
image="$(docker inspect --format '{{.Image}}' "$container")"
cli() {
  local name="$1"
  shift
  docker run --rm --name "$name" --no-healthcheck --env-file "$config/keys.env" --volume "$volume:$volume" --entrypoint bun "$@"
}

id="$(points | awk 'NR == 1')"
if [ -z "$id" ] || [ -n "$(find "$store/$id" -maxdepth 0 -mmin +720)" ]; then
  cli brains-nightly-capture --network none --workdir "$brain" --env "INIT_CWD=$brain" "$image" \\
    /app/node_modules/@rizom/brain/dist/brain.js backup --live --runtime /app --domain "$(cat "$config/domain")" --store "$store" \\
    || fail "the capture failed"
  drop_after 3
fi

id="$(points | awk 'NR == 1')"
[ -n "$id" ] || fail "the capture left no recovery point"
if [ "$(cat "$state/uploaded" 2>/dev/null || true)" != "$id" ]; then
  cli brains-nightly-upload --env-file "$config/bucket.env" --workdir /tmp --env INIT_CWD=/tmp "$image" \\
    /app/node_modules/@rizom/brain/dist/brain.js backup upload "$id" --store "$store" \\
    || fail "the upload failed; $id stays on this server"
  printf '%s\\n' "$id" >"$state/uploaded"
fi
drop_after 1
echo "nightly backup: $id is stored off this server"
`;

export const nightlyBackupServiceUnit: string = `[Unit]
Description=Back up this Brain off the server
After=docker.service network-online.target
Wants=network-online.target
StartLimitIntervalSec=20h
StartLimitBurst=4

[Service]
Type=oneshot
ExecStart=${SCRIPT_PATH}
TimeoutStartSec=3h
Restart=on-failure
RestartSec=30min
Nice=10
`;

/** Spread over two hours, so that a fleet does not upload at one moment. */
export const nightlyBackupTimerUnit: string = `[Unit]
Description=Back up this Brain every night

[Timer]
OnCalendar=*-*-* 01:00:00 UTC
RandomizedDelaySec=2h
Persistent=true
Unit=brains-nightly-backup.service

[Install]
WantedBy=timers.target
`;

const keySettings = ["BRAIN_BACKUP_KEY", "BRAIN_ENCRYPTION_KEY"];
const bucketSettings = [
  "BRAIN_BACKUP_S3_ENDPOINT",
  "BRAIN_BACKUP_S3_BUCKET",
  "BRAIN_BACKUP_S3_ACCESS_KEY_ID",
  "BRAIN_BACKUP_S3_SECRET_ACCESS_KEY",
];

function envFile(names: string[], env: NodeJS.ProcessEnv): string {
  return names
    .map((name) => {
      const value = env[name]?.trim();
      if (!value) throw new Error(`Nightly backup needs ${name}`);
      // Docker reads the file line by line, without quoting.
      if (/[\r\n]/.test(value)) throw new Error(`${name} must be one line`);
      return `${name}=${value}\n`;
    })
    .join("");
}

function installFile(path: string, content: string, mode: string): string {
  const encoded = Buffer.from(content, "utf8").toString("base64");
  return `printf '%s' '${encoded}' | base64 --decode >'${path}.new'
chmod ${mode} '${path}.new'
mv '${path}.new' '${path}'`;
}

/** Holds the keys: send it over stdin, never as an argument. */
export function buildNightlyBackupInstallScript(
  env: NodeJS.ProcessEnv,
): string {
  const keys = envFile(keySettings, env);
  const bucket = envFile(bucketSettings, env);
  const domain = env["BRAIN_DOMAIN"]?.trim();
  if (!domain || !/^[A-Za-z0-9.-]+$/.test(domain))
    throw new Error("Nightly backup needs BRAIN_DOMAIN");
  return `#!/usr/bin/env bash
set -euo pipefail
umask 077
[ "$(id -u)" -eq 0 ] || { echo "nightly backup: needs root" >&2; exit 1; }
[ -d '${BRAIN_VOLUME_ROOT}/brain' ] || { echo "nightly backup: this server has no live backup volume; see prepare-brain-volume.ts" >&2; exit 1; }
mkdir -p '${CONFIG_DIR}'
${installFile(`${CONFIG_DIR}/keys.env`, keys, "0600")}
${installFile(`${CONFIG_DIR}/bucket.env`, bucket, "0600")}
${installFile(`${CONFIG_DIR}/domain`, `${domain}\n`, "0600")}
${installFile(SCRIPT_PATH, nightlyBackupScript, "0755")}
${installFile(SERVICE_PATH, nightlyBackupServiceUnit, "0644")}
${installFile(TIMER_PATH, nightlyBackupTimerUnit, "0644")}
systemctl daemon-reload
systemctl enable --now brains-nightly-backup.timer
echo "nightly backup: installed"
`;
}

export async function installNightlyBackup(): Promise<void> {
  const child = Bun.spawn(
    [
      "ssh",
      "-F",
      requireEnv("BRAIN_SSH_CONFIG"),
      `root@${requireEnv("SERVER_IP")}`,
      "bash -s",
    ],
    {
      stdin: new Blob([buildNightlyBackupInstallScript(process.env)]),
      stdout: "inherit",
      stderr: "inherit",
    },
  );
  const exitCode = await child.exited;
  if (exitCode !== 0)
    throw new Error(`Nightly backup installation failed with exit ${exitCode}`);
}

if (import.meta.main) {
  await installNightlyBackup();
}
