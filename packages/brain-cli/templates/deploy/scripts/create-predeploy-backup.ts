import { Buffer } from "node:buffer";
import {
  capturePredeployBackup,
  captureConfigFromEnvironment,
} from "./predeploy-backup-capture";
import {
  PREDEPLOY_NOT_READY_EXIT,
  RESTORED_RECORD,
  renderBrainToStopFunction,
  renderColdCaptureFunctions,
  renderHomeserverBackupStep,
  renderPredeployReadinessProgram,
  renderRestoredPointFunction,
} from "./predeploy-backup-remote-steps";
import {
  ASSET_REPORT,
  appendWorkflowResult,
  parsePredeployBackupOutput,
  predeployBackupDiagnostic,
  predeployBackupFailureLines,
  predeployBackupLogLines,
  predeployBackupNotices,
  type PredeployBackupResult,
} from "./predeploy-backup-report";

export const DEFAULT_PREDEPLOY_BACKUP_RETENTION_COUNT = 5;
/** Four times the longest capture seen on the fleet (about five minutes). */
export const DEFAULT_PREDEPLOY_BACKUP_TIMEOUT_SECONDS = 1200;
export const PREDEPLOY_BACKUP_TOOL_VERSION = "brains-predeploy-backup-v1";

function shellSafe(value: string, name: string): string {
  if (!/^[A-Za-z0-9._-]+$/.test(value)) {
    throw new Error(`${name} contains unsupported characters`);
  }
  return value;
}

export function renderPredeployBackupRemoteScript(options?: {
  captureProgramBase64?: string;
  /** Where the brain's host paths live; tests point it at a scratch directory. */
  hostRoot?: string;
}): string {
  const captureProgramBase64 =
    options?.captureProgramBase64 ??
    Buffer.from("capture-program").toString("base64");
  const hostRoot = options?.hostRoot ?? "/opt";
  return `#!/usr/bin/env bash
set -euo pipefail
umask 077

TARGET_HANDLE="$1"
TARGET_VERSION="$2"
SERVICE_NAME="$3"
DEFAULT_RETENTION_COUNT="$4"
TOOL_VERSION="${PREDEPLOY_BACKUP_TOOL_VERSION}"
CAPTURE_PROGRAM_BASE64="${captureProgramBase64}"
host_root="${hostRoot}"
state_root="\${host_root}/brain-state"
runtime_root="\${host_root}/brain-runtime"
content_root="\${host_root}/brain-data"
backup_root="\${state_root}/backups"
fail() {
  echo "pre-deploy snapshot: $1" >&2
  exit 1
}

${renderRestoredPointFunction()}

${renderColdCaptureFunctions()}

${renderBrainToStopFunction()}

# A new server has no Docker yet. A Docker that does not answer may run a brain.
up=""
if command -v docker >/dev/null 2>&1; then
  up="$(web_containers)" || fail "Docker does not say whether a brain runs here"
fi
mapfile -t containers < <(printf '%s' "$up")
if [ "\${#containers[@]}" -gt 1 ]; then
  echo "pre-deploy snapshot: \${#containers[@]} brains run on this server, as after a deploy that was cut off" >&2
  brain_to_stop "\${containers[@]}" >&2
  exit 1
fi
# Why the brain cannot make the snapshot itself; empty when it can.
cold=""
container="\${containers[0]:-}"
if [ -z "$container" ]; then
  # A deploy copies brain.yaml before its brain starts, so that file alone is
  # not a brain's state.
  has_state=false
  for name in "\${directories[@]}"; do
    path="$host_root/$name"
    if [ -d "$path" ] && find "$path" -mindepth 1 -path "$backup_root" -prune -o -print -quit 2>/dev/null | grep -q .; then
      has_state=true
      break
    fi
  done
  if [ "$has_state" = false ]; then
    echo "pre-deploy snapshot: not applicable (new server)"
    exit 0
  fi
  # Nothing ran on it yet, so the recovery point still holds all of it.
  if point="$(restored_point)"; then
    echo "pre-deploy snapshot: not applicable (restored from $point)"
    exit 0
  fi
  cold="no brain runs here; its files were copied as they are"
  container="$(last_stopped)"
else
  rm -f "$host_root/${RESTORED_RECORD}"
  # A brain that is starting soon turns out healthy, unhealthy or restarting.
  for attempt in $(seq 1 60); do
    status="$(docker inspect "$container" --format '{{.State.Status}}')"
    health="$(docker inspect "$container" --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}')"
    [ "$status $health" = "running starting" ] || break
    sleep 2
  done
  found="$status and $health"
  if [ "$found" = "running and healthy" ]; then
    readiness=0
    docker exec "$container" bun -e '
${renderPredeployReadinessProgram()}' || readiness=$?
    if [ "$readiness" -eq ${PREDEPLOY_NOT_READY_EXIT} ]; then
      found="not ready"
    elif [ "$readiness" -ne 0 ]; then
      exit 1
    fi
  fi
  if [ "$found" != "running and healthy" ]; then
    cold="the brain here is $found; it was stopped while its files were copied as they are"
  fi
fi

back_up_homeserver() {
${renderHomeserverBackupStep({ dir: `${hostRoot}/brain-matrix` })}
}
if [ -z "$cold" ]; then
  back_up_homeserver
elif homeserver_answers; then
  # One that restarts all the time can run for a moment and make no backup.
  set +e
  (set -e; back_up_homeserver)
  if [ "$?" -ne 0 ]; then
    copies_homeserver=true
  fi
  set -e
else
  copies_homeserver=true
fi

if [ -z "$cold" ]; then
  required_databases=(
    "$state_root/brain.db"
    "$state_root/brain-jobs.db"
    "$state_root/conversations.db"
    "$state_root/embeddings.db"
    "$state_root/runtime-state.db"
    "$runtime_root/auth/auth.db"
  )
  for database in "\${required_databases[@]}"; do
    if [ ! -f "$database" ]; then
      echo "pre-deploy snapshot: required database missing" >&2
      exit 1
    fi
  done
  if [ ! -d "$content_root" ]; then
    echo "pre-deploy snapshot: content directory missing" >&2
    exit 1
  fi
fi

# Oldest first by capture time: a name ends in the capture's UTC stamp, after
# a target label that is usually a commit hash, so the whole name does not
# sort by age. A name without a stamp is never counted or removed.
# The newest snapshot a healthy brain made stays: repairs that fail one after
# the other must not push it out.
prune_verified() {
  local limit="$1"
  local preserve="\${2:-}"
  local candidates=()
  local candidate captured healthy=""
  shopt -s nullglob
  for candidate in "$backup_root"/predeploy-"$TARGET_HANDLE"-*; do
    case "$candidate" in *.incomplete) continue ;; esac
    [ -d "$candidate" ] || continue
    [ -f "$candidate/manifest.json" ] || continue
    [ -f "$candidate/manifest.sha256" ] || continue
    grep -q '"outcome": "verified"' "$candidate/manifest.json" || continue
    captured="\${candidate##*-}"
    [[ "$captured" =~ ^[0-9]{8}T[0-9]{6}Z$ ]] || continue
    candidates+=("$captured $candidate")
  done
  shopt -u nullglob
  if [ "\${#candidates[@]}" -le "$limit" ]; then return; fi
  mapfile -t candidates < <(printf '%s\n' "\${candidates[@]}" | sort | cut -d' ' -f2-)
  for candidate in "\${candidates[@]}"; do
    grep -q '"method": "cold"' "$candidate/manifest.json" || healthy="$candidate"
  done
  local remove_count=$((\${#candidates[@]} - limit))
  for candidate in "\${candidates[@]}"; do
    [ "$remove_count" -gt 0 ] || break
    [ "$candidate" != "$preserve" ] || continue
    [ "$candidate" != "$healthy" ] || continue
    rm -rf -- "$candidate"
    remove_count=$((remove_count - 1))
  done
}

install -d -m 700 "$backup_root"
# One capture at a time per server. The lock ends with the run that holds it,
# so while it is held, every half-written snapshot is from a run that died.
exec 9> "$backup_root/.predeploy.lock"
if ! flock -n 9; then
  echo "pre-deploy snapshot: another capture is running on this server" >&2
  exit 1
fi
shopt -s nullglob
for abandoned in "$backup_root"/predeploy-*.incomplete; do
  rm -rf -- "$abandoned"
done
shopt -u nullglob
prune_verified "$DEFAULT_RETENTION_COUNT"
if [ -n "$cold" ]; then
  base_bytes="$(cold_bytes)"
else
  state_bytes=0
  for database in "\${required_databases[@]}"; do
    state_bytes=$((state_bytes + $(stat -c %s "$database")))
  done
  content_bytes="$(du -sb "$content_root" | cut -f1)"
  base_bytes=$((state_bytes + content_bytes))
fi
required_bytes=$((base_bytes + base_bytes / 2 + 1073741824))
available_bytes="$(df --output=avail -B1 "$state_root" | tail -1 | tr -d ' ')"
if [ "$available_bytes" -lt "$required_bytes" ]; then
  echo "pre-deploy snapshot: insufficient disk" >&2
  exit 1
fi

target_label="\${TARGET_VERSION:0:12}"
# A name holds the second it was made in. When the last run took this one,
# the next second is free.
name_snapshot() {
  started_at="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  snapshot_id="predeploy-\${TARGET_HANDLE}-\${target_label}-$(date -u -d "$started_at" +%Y%m%dT%H%M%SZ)"
  [ ! -e "$backup_root/$snapshot_id" ]
}
until name_snapshot; do sleep 1; done
incomplete="\${backup_root}/\${snapshot_id}.incomplete"
final="\${backup_root}/\${snapshot_id}"
container_backup="/data/backups/\${snapshot_id}.incomplete"
# A failed or interrupted run removes its own half-written copy, except which
# assets failed; once the snapshot is finalized there is nothing left to remove.
trap 'start_again; mv -f -- "$incomplete/brain.db.asset-verify.json" "$backup_root/${ASSET_REPORT}" 2>/dev/null || true; rm -rf -- "$incomplete"' EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM
install -d -m 700 "$incomplete"

host_identifier="$(hostname)"
source_version=unknown
source_image_id=""
source_image_digest=""
if [ -n "$container" ]; then
  if [ -n "$cold" ]; then
    source_version="$(stopped_version "$container")"
  else
    source_version="$(docker exec "$container" bun -e 'const pkg = await Bun.file("/app/node_modules/@rizom/brain/package.json").json(); process.stdout.write(pkg.version)')"
  fi
  source_image_id="$(docker inspect "$container" --format '{{.Image}}')"
  source_image_digest="$(docker image inspect "$source_image_id" --format '{{join .RepoDigests ","}}' || [ -n "$cold" ])"
  docker inspect "$container" --format '{{json .State}}' > "$incomplete/container-state.json"
  docker inspect "$container" --format '{{json .Mounts}}' > "$incomplete/container-mounts.json"
  printf '%s\n' "$container" > "$incomplete/container-id.txt"
  printf '%s\n' "$source_image_id" > "$incomplete/container-image-id.txt"
  printf '%s\n' "$source_image_digest" > "$incomplete/container-image-digest.txt"
fi
[ -n "$cold" ] && [ ! -f "$host_root/brain.yaml" ] || cp "$host_root/brain.yaml" "$incomplete/brain.yaml"

if [ -n "$cold" ]; then
  copy_stopped_brain
else
  printf '%s' "$CAPTURE_PROGRAM_BASE64" | base64 -d | docker exec -i \
    -e BACKUP_DIR="$container_backup" \
    -e SNAPSHOT_ID="$snapshot_id" \
    -e TARGET_HANDLE="$TARGET_HANDLE" \
    -e HOST_IDENTIFIER="$host_identifier" \
    -e STARTED_AT="$started_at" \
    -e SOURCE_VERSION="$source_version" \
    -e TARGET_VERSION="$TARGET_VERSION" \
    -e TOOL_VERSION="$TOOL_VERSION" \
    -e CONTAINER_ID="$container" \
    -e SOURCE_IMAGE_ID="$source_image_id" \
    -e SOURCE_IMAGE_DIGEST="$source_image_digest" \
    "$container" bun run - --capture
fi

chmod 600 "$incomplete"/*
(
  cd "$incomplete"
  sha256sum manifest.json > manifest-checksum.txt
  chmod 600 manifest-checksum.txt
  : > manifest.sha256
  while IFS= read -r file; do
    sha256sum "$file" >> manifest.sha256
  done < <(find . -mindepth 1 -maxdepth 1 -type f ! -name manifest.sha256 -printf '%f\n' | sort)
  chmod 600 manifest.sha256
  sha256sum --check manifest.sha256 >/dev/null
)

test "$(stat -c %a "$incomplete")" = 700
if find "$incomplete" -mindepth 1 -maxdepth 1 -type f ! -perm 600 -print -quit | grep -q .; then
  echo "pre-deploy snapshot: invalid file permissions" >&2
  exit 1
fi
mv "$incomplete" "$final"
(cd "$final" && sha256sum --check manifest.sha256 >/dev/null)
prune_verified "$DEFAULT_RETENTION_COUNT" "$final"

duration_seconds=$(( $(date -u +%s) - $(date -u -d "$started_at" +%s) ))
total_bytes="$(du -sb "$final" | cut -f1)"
[ -z "$cold" ] || echo "pre-deploy snapshot: $cold" >&2
echo "SNAPSHOT_ID=$snapshot_id"
echo "BACKUP=$final"
echo "SOURCE_VERSION=$source_version"
echo "TARGET_VERSION=$TARGET_VERSION"
echo "TOTAL_BYTES=$total_bytes"
echo "DURATION_SECONDS=$duration_seconds"
echo "VERIFICATION=passed"
`;
}

export async function runPredeployBackup(): Promise<PredeployBackupResult> {
  const serverIp = shellSafe(process.env["SERVER_IP"] ?? "", "SERVER_IP");
  const targetHandle = shellSafe(
    process.env["TARGET_HANDLE"] ?? "",
    "TARGET_HANDLE",
  );
  const targetVersion = shellSafe(
    process.env["TARGET_VERSION"] ?? "",
    "TARGET_VERSION",
  );
  const serviceName = shellSafe(
    process.env["SERVICE_NAME"] ?? "",
    "SERVICE_NAME",
  );
  const sshUser = shellSafe(process.env["SSH_USER"] ?? "root", "SSH_USER");
  const retention = Number(
    process.env["PREDEPLOY_BACKUP_RETENTION_COUNT"] ??
      DEFAULT_PREDEPLOY_BACKUP_RETENTION_COUNT,
  );
  if (!Number.isInteger(retention) || retention < 1 || retention > 100) {
    throw new Error(
      "PREDEPLOY_BACKUP_RETENTION_COUNT must be between 1 and 100",
    );
  }

  // The whole session, homeserver backup and capture included; a hung SSH
  // connection or container command would otherwise hold the deploy job.
  const timeoutSeconds = Number(
    process.env["PREDEPLOY_BACKUP_TIMEOUT_SECONDS"] ??
      DEFAULT_PREDEPLOY_BACKUP_TIMEOUT_SECONDS,
  );
  if (
    !Number.isInteger(timeoutSeconds) ||
    timeoutSeconds < 1 ||
    timeoutSeconds > 3600
  ) {
    throw new Error(
      "PREDEPLOY_BACKUP_TIMEOUT_SECONDS must be between 1 and 3600",
    );
  }

  const sshConfig = process.env["BRAIN_SSH_CONFIG"];
  if (!sshConfig) throw new Error("Verify the deployment host before backup");
  // The capture program runs in the container, where only its own source is.
  const source = await Bun.file(
    new URL("./predeploy-backup-capture.ts", import.meta.url),
  ).arrayBuffer();
  const remoteScript = renderPredeployBackupRemoteScript({
    captureProgramBase64: Buffer.from(source).toString("base64"),
  });
  const child = Bun.spawn(
    [
      "ssh",
      "-F",
      sshConfig,
      `${sshUser}@${serverIp}`,
      "bash",
      "-s",
      "--",
      targetHandle,
      targetVersion,
      serviceName,
      String(retention),
    ],
    {
      stdin: "pipe",
      stdout: "pipe",
      stderr: "pipe",
      timeout: timeoutSeconds * 1000,
      killSignal: "SIGTERM",
    },
  );
  await child.stdin.write(remoteScript);
  await child.stdin.end();
  const output = Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  const exitCode = await child.exited;
  if (child.signalCode !== null) {
    // Nothing is finalized: the next capture removes a half-written
    // snapshot, and refuses while a capture left behind still holds the
    // server's lock. Output is not awaited: a process the session started
    // may still hold it open.
    throw new Error(
      `Predeploy backup did not finish within ${timeoutSeconds} seconds; its SSH session was stopped`,
    );
  }
  const [stdout, stderr] = await output;
  if (exitCode !== 0) {
    for (const line of predeployBackupFailureLines(stdout, stderr)) {
      console.log(line);
    }
    const diagnostic = predeployBackupDiagnostic(stderr);
    throw new Error(
      `Predeploy backup failed${diagnostic ? `: ${diagnostic}` : ""}`,
    );
  }
  for (const notice of predeployBackupNotices(stderr)) console.log(notice);
  const result = parsePredeployBackupOutput(stdout);
  appendWorkflowResult(result);
  for (const line of predeployBackupLogLines(result)) console.log(line);
  return result;
}

if (import.meta.main) {
  if (process.argv.includes("--capture")) {
    await capturePredeployBackup(captureConfigFromEnvironment());
  } else {
    await runPredeployBackup();
  }
}
