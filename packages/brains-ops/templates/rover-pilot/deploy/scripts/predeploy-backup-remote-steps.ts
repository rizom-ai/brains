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
 * that does not answer within `timeoutMs` is refused rather than waited on.
 */
export function renderPredeployReadinessProgram(
  healthUrl: string = "http://127.0.0.1:8080/health/ready",
  timeoutMs: number = 15_000,
): string {
  return `const signal = AbortSignal.timeout(${timeoutMs});
const answer = await fetch(${JSON.stringify(healthUrl)}, { signal }).then(async (response) => ({ response, health: await response.json() })).catch((error) => {
  console.error("pre-deploy snapshot: current runtime did not answer its readiness check (" + (error?.name ?? "error") + ")");
  process.exit(1);
});
const { response, health } = answer;
const queue = health.resources?.queue;
if (response.status !== 200 || health.status !== "ready") {
  console.error("pre-deploy snapshot: current runtime is not ready");
  process.exit(1);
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
 * Before a deploy, a fresh online backup of the brain's homeserver, when one
 * runs beside it: a SIGUSR2 makes Tuwunel back its database up into
 * `<dir>/backup`, beside the configuration that holds its secrets, and the
 * step waits until the new backup is there. That backup has no media, so the
 * files people sent are kept beside it, after it: each file it names is there.
 * They are written once and never changed, so a second name for each is a
 * copy that takes no room. Refuses the deploy when none
 * appears, as the rest of the predeploy backup does.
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
  docker kill --signal USR2 "$homeserver" >/dev/null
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
