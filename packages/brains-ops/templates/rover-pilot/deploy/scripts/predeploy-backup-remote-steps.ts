/** The readiness program's exit code for a brain that cannot answer for itself. */
export const PREDEPLOY_NOT_READY_EXIT = 3;

/**
 * Run inside the current runtime before capture. The snapshot proves itself
 * (transactional copies, quick_check, checksums), so it needs a serving
 * runtime with no queued work, not a healthy one: a deploy is often the fix
 * for whatever a plugin reports as degraded. Degradation is named, not refused.
 * A job whose lease expired is abandoned, not running: the next worker
 * reclaims and reruns it, so it is named and backed up as it stands. So is a
 * pending job this version never claims (a newer version queued it, or its
 * plugin is gone): it cannot drain, and waits for a version that runs it.
 * A runtime from before the count was reported has none to name. A runtime
 * that does not answer within `timeoutMs` is not waited on: it ends with
 * `PREDEPLOY_NOT_READY_EXIT`, as one that is not ready does, and the snapshot
 * is then made without it.
 */
export function renderPredeployReadinessProgram(
  healthUrl: string = "http://127.0.0.1:8080/health/ready",
  timeoutMs: number = 15_000,
): string {
  return `const signal = AbortSignal.timeout(${timeoutMs});
const answer = await fetch(${JSON.stringify(healthUrl)}, { signal }).then(async (response) => ({ response, health: await response.json() })).catch((error) => {
  console.error("pre-deploy snapshot: current runtime did not answer its readiness check (" + (error?.name ?? "error") + ")");
  process.exit(${PREDEPLOY_NOT_READY_EXIT});
});
const { response, health } = answer;
const queue = health.resources?.queue;
if (response.status !== 200 || health.status !== "ready") {
  console.error("pre-deploy snapshot: current runtime is not ready");
  process.exit(${PREDEPLOY_NOT_READY_EXIT});
}
const abandoned = queue?.staleLeaseCount ?? 0;
const unclaimable = queue?.unclaimablePending ?? 0;
const pending = typeof queue?.totals?.pending === "number" ? queue.totals.pending - unclaimable : "?";
if (queue && (pending !== 0 || queue.totals?.processing !== abandoned)) {
  console.error("pre-deploy snapshot: job queue is not idle (" + pending + " pending, " + (queue.totals?.processing ?? "?") + " processing, " + abandoned + " abandoned); rerun once it drains");
  process.exit(1);
}
if (unclaimable > 0) {
  console.error("pre-deploy snapshot: " + unclaimable + " pending job(s) cannot run on this version; backing them up as they stand");
}
if (abandoned > 0) {
  console.error("pre-deploy snapshot: " + abandoned + " abandoned job(s) will rerun after the deploy");
}
if (health.operationalStatus !== "operational") {
  const degraded = (health.checks ?? []).filter((check) => check.status !== "healthy").map((check) => check.name);
  console.error("pre-deploy snapshot: runtime is degraded (" + degraded.join(", ") + "); backing it up anyway");
}
`;
}

/**
 * What `place-restored-brain.ts` leaves on the server: the recovery point in a
 * comment, and a `sha256sum --check` line for each file it placed. In a
 * directory that no recovery point includes.
 */
export const RESTORED_RECORD = "brain-state/backups/restored.sha256";

/**
 * A bash function that prints the recovery point this server was restored
 * from, and fails unless its data is still exactly what was placed: every file
 * unchanged, none added, nothing built. Once a brain has run on it, it is not.
 */
export function renderRestoredPointFunction(): string {
  return `restored_point() (
  cd "$host_root" || exit 1
  record='${RESTORED_RECORD}'
  point="$(sed -n '1s/^# \\([0-9a-f-]\\{36\\}\\)$/\\1/p' "$record" 2>/dev/null)"
  [ -n "$point" ] || exit 1
  [ -z "$(find brain-dist -mindepth 1 -print -quit 2>/dev/null)" ] || exit 1
  placed="$(grep -vc '^#' "$record")"
  present="$(find brain-state brain-runtime brain-data ! -type d ! -path "$record" -printf . | wc -c)"
  [ "$placed" = "$present" ] || exit 1
  sha256sum --check --status --strict "$record" || exit 1
  echo "$point"
)`;
}

/**
 * A bash function that says which of several running brains to stop, by its
 * container's name. A deploy that is cut off leaves two: the new one is there
 * before the proxy sends visitors to it, and the old one until after that. So
 * the proxy's target is the one to keep.
 *
 * It only says so. A deploy that still runs also has two for a moment, and
 * nothing on the server tells it from one that was cut off: both hold Kamal's
 * lock.
 */
export function renderBrainToStopFunction(): string {
  return `brain_to_stop() {
  local id name routes visited="" idle=""
  routes="$(docker exec kamal-proxy kamal-proxy list 2>/dev/null || true)"
  for id in "$@"; do
    name="$(docker inspect "$id" --format '{{.Name}}' 2>/dev/null || echo "$id")"
    name="\${name#/}"
    # The proxy knows a container by the first characters of its ID.
    if [[ "$routes" == *"\${id:0:12}:"* ]]; then visited+=" $name"; else idle+=" $name"; fi
  done
  if [ -n "$visited" ] && [ -n "$idle" ]; then
    echo "Visitors reach$visited. Nothing sends them to$idle."
    echo "If no other deploy is running, stop that one on the server and deploy again: docker stop --time 30$idle"
  else
    idle="$visited$idle"
    idle="\${idle# }"
    echo "The proxy does not say which of them visitors reach: \${idle// /, }."
    echo "If no other deploy is running, stop one of them on the server with docker stop --time 30 <name>, and deploy again: that replaces the other."
  fi
}`;
}

/**
 * Bash functions that copy the files of a brain that cannot make its own
 * snapshot: one that is stopped, unhealthy, restarting or not ready.
 *
 * - `state.tar` holds every durable directory as it is, so a database comes
 *   with its `-wal` file. It needs no image and no working database.
 * - Nothing writes meanwhile: what runs is stopped, and started again before
 *   the run ends, however it ends. The health watchdog waits.
 * - The copy is compared with the files, and refused when a brain started.
 *
 * The directories are `BRAIN_VOLUME_DIRECTORIES` and the lock is the
 * watchdog's own; they are repeated because those scripts need `./helpers`,
 * and this one is used without.
 */
export function renderColdCaptureFunctions(): string {
  return `directories=(brain-data brain-runtime brain-state brain-config brain-matrix)
watchdog_lock="\${BRAIN_WATCHDOG_LOCK_PATH:-/run/brains-health-watchdog.lock}"
# What the homeserver keeps beside its database is a copy of it.
not_copied=(brain-state/backups brain-matrix/backup brain-matrix/backup-media)
copies_homeserver=false
stopped=()

web_containers() {
  docker ps "$@" --filter "label=service=\${SERVICE_NAME}" --filter label=role=web --format '{{.ID}}'
}
# The brain whose files these are: the one that stopped last. A newer container
# can be of a version that never started.
last_stopped() {
  local ids
  command -v docker >/dev/null 2>&1 || return 0
  ids="$(web_containers --all)"
  [ -z "$ids" ] || docker inspect $ids --format '{{.State.FinishedAt}} {{.Id}}' | sort | awk 'END { print $2 }'
}
# A homeserver without a database waits for the brain to configure it.
homeserver_answers() {
  [ -d "$host_root/brain-matrix/db" ] \\
    && [ "$(docker inspect "\${SERVICE_NAME}-matrix" --format '{{.State.Status}}' 2>/dev/null)" = running ]
}
running_here() {
  command -v docker >/dev/null 2>&1 || return 0
  web_containers || return 1
  [ "$copies_homeserver" = false ] || docker ps --filter "name=^\${SERVICE_NAME}-matrix$" --format '{{.ID}}'
}
copied_directories() {
  local name
  for name in "\${directories[@]}"; do
    [ "$name" != brain-matrix ] || [ "$copies_homeserver" = true ] || continue
    [ ! -d "$host_root/$name" ] || echo "$name"
  done
}
# A brain that still runs can remove a file while this counts.
cold_bytes() {
  copied_directories \\
    | (cd "$host_root" && xargs du -sbc "\${not_copied[@]/#/--exclude=}" 2>/dev/null || true) \\
    | awk 'END { print $1 }'
}
stopped_version() {
  local version
  version="$(docker cp "$1:/app/node_modules/@rizom/brain/package.json" - 2>/dev/null \\
    | tar -xO 2>/dev/null | sed -n 's/.*"version": *"\\([^"]*\\)".*/\\1/p' | awk 'NR == 1' || true)"
  echo "\${version:-unknown}"
}
start_again() {
  local id
  for id in "\${stopped[@]}"; do
    docker start "$id" >/dev/null || echo "pre-deploy snapshot: container $id was stopped for the copy and does not start again" >&2
  done
  stopped=()
}
copy_stopped_brain() {
  local copied up id archive="$incomplete/state.tar"
  mapfile -t copied < <(copied_directories)
  up="$(running_here)" || fail "Docker does not say what runs here"
  if [ -n "$up" ]; then
    exec 8>"$watchdog_lock"
    flock -w 120 8 || fail "the health watchdog does not finish"
  fi
  for id in $up; do
    stopped+=("$id")
    docker stop --time 30 "$id" >/dev/null
  done
  tar -C "$host_root" --anchored --no-wildcards "\${not_copied[@]/#/--exclude=}" -cf "$archive" "\${copied[@]}" 2>/dev/null \\
    || fail "the brain's files could not be copied"
  tar -C "$host_root" --compare --file="$archive" >/dev/null 2>&1 \\
    || fail "the copy differs from the brain's files"
  up="$(running_here)" || fail "Docker does not say what runs here"
  [ -z "$up" ] || fail "a brain started while its files were copied"
  start_again
  exec 8>&-
  cat >"$incomplete/manifest.json" <<MANIFEST
{
  "schemaVersion": 1,
  "outcome": "verified",
  "method": "cold",
  "snapshotId": "$snapshot_id",
  "targetHandle": "$TARGET_HANDLE",
  "host": "$host_identifier",
  "startedAt": "$started_at",
  "sourceVersion": "$source_version",
  "targetVersion": "$TARGET_VERSION",
  "toolVersion": "$TOOL_VERSION",
  "containerId": "$container",
  "imageId": "$source_image_id",
  "imageDigest": "$source_image_digest",
  "completedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "stateArchive": "state.tar",
  "directories": [$(printf '"%s"\\n' "\${copied[@]}" | paste -sd,)]
}
MANIFEST
}`;
}

/**
 * Before a deploy, a fresh online backup of the brain's homeserver, when one
 * runs beside it: a SIGUSR2 makes Tuwunel back its database up into
 * `<dir>/backup`, beside the configuration that holds its secrets, and the
 * step waits until the new backup is there. That backup has no media, so the
 * files people sent are kept beside it, after it: each file it names is there.
 * They are written once and never changed, so a second name for each is a
 * copy that takes no room. Refuses the deploy when none
 * appears, as the rest of the predeploy backup does.
 *
 * The host sends the signal. After a `docker kill`, whatever the signal, Docker
 * no longer starts the container when it crashes or the server reboots, and the
 * image holds only Tuwunel, so `docker exec` has no `kill` to run.
 */
export function renderHomeserverBackupStep(
  options: { dir?: string; waitSeconds?: number } = {},
): string {
  const dir = options.dir ?? "/opt/brain-matrix";
  const waitSeconds = options.waitSeconds ?? 120;
  return `homeserver="\${SERVICE_NAME}-matrix"
if docker ps --filter "name=^\${homeserver}$" --format '{{.Names}}' | grep -qx "$homeserver"; then
  # Tuwunel keeps a set number of backups and numbers each one, so a new
  # backup shows as a higher id rather than as one more file.
  latest_homeserver_backup() {
    find "${dir}/backup/meta" -maxdepth 1 -type f -printf '%f\\n' 2>/dev/null | grep -E '^[0-9]+$' | sort -n | tail -n 1 || true
  }
  before="$(latest_homeserver_backup)"
  before="\${before:-0}"
  homeserver_pid="$(docker inspect "$homeserver" --format '{{.State.Pid}}')"
  # Zero while it restarts, and a signal to zero goes to this script itself.
  if [ "$homeserver_pid" -le 0 ]; then
    echo "pre-deploy snapshot: the homeserver is not running" >&2
    exit 1
  fi
  kill -USR2 "$homeserver_pid"
  after="$before"
  for attempt in $(seq 1 ${waitSeconds}); do
    after="$(latest_homeserver_backup)"
    after="\${after:-0}"
    [ "$after" -gt "$before" ] && break
    sleep 1
  done
  if [ "$after" -le "$before" ]; then
    echo "pre-deploy snapshot: the homeserver's backup did not appear in ${dir}/backup" >&2
    exit 1
  fi
  if [ -d "${dir}/db/media" ]; then
    rm -rf "${dir}/backup-media.new"
    cp -al "${dir}/db/media" "${dir}/backup-media.new"
    rm -rf "${dir}/backup-media"
    mv "${dir}/backup-media.new" "${dir}/backup-media"
  fi
  echo "pre-deploy snapshot: homeserver backed up in ${dir}/backup"
fi
`;
}
