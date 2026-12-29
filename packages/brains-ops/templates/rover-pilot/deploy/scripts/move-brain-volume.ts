import { requireEnv } from "./helpers";
import { BRAIN_WATCHDOG_LABEL_FILTER } from "./install-health-watchdog";
import {
  BRAIN_VOLUME_DIRECTORIES,
  BRAIN_VOLUME_ROOT,
  configureMountsShell,
} from "./prepare-brain-volume";

const UNIT = "brains-move-volume";

/**
 * How far a move is, told from what is on the server, so a run knows what one
 * that was killed left. A generated repository holds this file on its own, so
 * the steps are declared here without the library that checks them.
 */
export const VOLUME_MOVE = {
  name: "brain volume move",
  initial: ["apart"],
  states: ["apart", "moving", "started", "moved", "settled"],
  steps: {
    /** `moving` exists from the first change to the server. */
    begin: { from: ["apart"], to: "moving" },
    /** The brain is about to start on the volume, and may write to it. */
    start: { from: ["moving"], to: "started" },
    /** From `started` only by the run that started it: it never got ready. */
    undo: { from: ["moving", "started"], to: "apart" },
    /** The brain answers from the volume; the deploy lock is still held. */
    finish: { from: ["started"], to: "moved" },
    /** `lock` goes last, after the lock it names. */
    release: { from: ["moved"], to: "settled" },
  },
} as const;

/**
 * Move a running brain's durable directories into a btrfs subvolume, so
 * `brain backup --live` can snapshot them. The volume is a file on the
 * server's own disk, with its whole size reserved up front.
 *
 * - Copies while the brain runs, then stops it for a second copy of what
 *   changed. Only that copy, the switch and the start are downtime.
 * - Undoes everything unless the brain answers ready from the new volume.
 * - `/opt/brain-before-volume/moving` exists from the first change to the
 *   last: a run that finds it undoes what an interrupted one left.
 * - `/opt/brain-before-volume/started` exists beside it from just before the
 *   brain starts on the volume: what it writes there is nowhere else, so a run
 *   that finds it finishes the move, or changes nothing when the brain is not
 *   ready.
 * - `/opt/brain-before-volume/lock` exists while the deploy lock is held: a
 *   run that finds only that one releases the lock.
 * - The old directories stay in `/opt/brain-before-volume`.
 * - Reserved space must stay reserved: Ubuntu's weekly fstrim punches holes in
 *   the file, and on a full disk the brain's writes would then fail. So the
 *   space is reserved again right after each trim, and before Docker starts;
 *   `fallocate` fills holes and leaves data alone.
 */
export function renderMoveBrainVolumeScript(): string {
  return `#!/usr/bin/env bash
set -euo pipefail
umask 077
size_gb="$1"
volume="${BRAIN_VOLUME_ROOT}"
brain="$volume/brain"
image="/opt/brain-volume.img"
before="/opt/brain-before-volume"
reserve_dropins=(/etc/systemd/system/fstrim.service.d/brain-volume.conf /etc/systemd/system/docker.service.d/brain-volume-reserve.conf)
directories=(${BRAIN_VOLUME_DIRECTORIES.join(" ")})
fail() {
  echo "brain volume: $1" >&2
  exit 1
}
[ "$(id -u)" -eq 0 ] || fail "needs root"

${configureMountsShell}

ready() {
  local id attempt
  for attempt in $(seq 1 90); do
    id="$(docker ps --filter label=${BRAIN_WATCHDOG_LABEL_FILTER} --filter label=role=web --format '{{.ID}}' | awk 'NR == 1')"
    if [ -n "$id" ] && docker exec "$id" curl --fail --silent --max-time 5 --output /dev/null http://127.0.0.1:8080/health/ready; then
      return 0
    fi
    sleep 2
  done
  return 1
}

# Every step holds whatever the interrupted run had reached.
undo() {
  local name
  # First, so that a run which finds this one cut off undoes the rest.
  rm -f "$before/started"
  if [ -s "$before/containers" ]; then
    xargs docker stop --time 30 <"$before/containers" >/dev/null 2>&1 || true
  fi
  for name in "\${directories[@]}"; do
    if mountpoint --quiet "/opt/$name"; then umount "/opt/$name"; fi
    if [ -e "$before/$name" ]; then
      if [ -d "/opt/$name" ]; then rmdir "/opt/$name"; fi
      mv "$before/$name" "/opt/$name"
    fi
  done
  if [ -e "$before/brain.yaml" ]; then mv -f "$before/brain.yaml" /opt/brain.yaml; fi
  if [ -e "$before/fstab" ]; then
    cp "$before/fstab" /etc/fstab.brain-volume
    chmod 644 /etc/fstab.brain-volume
    mv /etc/fstab.brain-volume /etc/fstab
  fi
  rm -f /etc/systemd/system/docker.service.d/brain-volume.conf /etc/systemd/system/docker.socket.d/brain-volume.conf "\${reserve_dropins[@]}"
  systemctl daemon-reload
  if mountpoint --quiet "$volume"; then umount "$volume"; fi
  rm -f "$image"
  if [ -d "$volume" ]; then rmdir "$volume"; fi
  # After a crash Docker may have been waiting for mounts that are now gone.
  systemctl start docker.socket docker.service
  if [ -s "$before/containers" ]; then xargs docker start <"$before/containers" >/dev/null; fi
  release
  rm -rf "$before"
}
lock_details="$(echo "Moving the brain to its backup volume" | base64)"
release() {
  local lock
  systemctl start brains-health-watchdog.timer 2>/dev/null || true
  if [ -s "$before/lock" ]; then
    lock="$(cat "$before/lock")"
    # A deploy may have taken the lock since: that one is left.
    if [ ! -e "$lock/details" ] || [ "$(cat "$lock/details")" = "$lock_details" ]; then rm -rf "$lock"; fi
    rm -f "$before/lock"
  fi
}
move_state() {
  if [ -e "$before/moving" ] && [ -e "$before/started" ]; then echo started
  elif [ -e "$before/moving" ]; then echo moving
  elif [ "$(findmnt --noheadings --output FSTYPE --mountpoint "$volume" || true)" != btrfs ]; then echo apart
  elif [ -e "$before/lock" ]; then echo moved
  else echo settled; fi
}

finish() {
  rm "$before/moving"
  release
}
on_volume() {
  local name
  for name in "\${directories[@]}"; do
    [ "/opt/$name" -ef "$brain/$name" ] || return 1
  done
}

case "$(move_state)" in
  started)
    on_volume || fail "the brain started on the new volume, but its directories are not mounted from there; nothing was changed"
    systemctl start docker.socket docker.service
    xargs docker start <"$before/containers" >/dev/null || fail "the brain started on the new volume, but does not start now; nothing was changed"
    ready || fail "the brain started on the new volume, but is not ready; nothing was changed. Run this again once it is"
    finish
    echo "brain volume: finished the interrupted move. The old directories are in $before"
    exit 0
    ;;
  moving)
    undo
    ready || fail "undid an interrupted move, but the brain is not ready"
    fail "undid an interrupted move; the brain runs from its old directories. Run this again"
    ;;
  moved)
    release
    echo "brain volume: already in place; finished the cleanup of the move"
    exit 0
    ;;
  settled)
    echo "brain volume: already in place"
    exit 0
    ;;
  apart) ;;
esac

# Refuse before changing anything.
[ ! -e "$before" ] || fail "$before exists"
[ ! -e "$image" ] || fail "$image exists"
[ ! -e "$volume" ] || [ -z "$(ls -A "$volume")" ] || fail "$volume is not empty"
! grep -q "$volume" /etc/fstab || fail "/etc/fstab already names $volume"
[ -f /opt/brain.yaml ] && [ ! -L /opt/brain.yaml ] || fail "/opt/brain.yaml is not a file"
for name in "\${directories[@]}"; do
  [ ! -L "/opt/$name" ] || fail "/opt/$name is a link"
  ! mountpoint --quiet "/opt/$name" || fail "/opt/$name is a mount"
done
ready || fail "the brain is not ready"
containers="$(docker ps --quiet | while read -r id; do
  if docker inspect --format '{{range .Mounts}}{{println .Source}}{{end}}' "$id" | grep -q '^/opt/brain'; then echo "$id"; fi
done)"
service="$(docker ps --filter label=${BRAIN_WATCHDOG_LABEL_FILTER} --filter label=role=web --format '{{.Label "service"}}' | awk 'NR == 1')"
[ "$(docker ps --quiet --filter label=${BRAIN_WATCHDOG_LABEL_FILTER} --filter label=role=web | wc -l)" -eq 1 ] || fail "more than one brain runs here; is a deploy running?"
used_mb="$(du --summarize --total --block-size=1M "\${directories[@]/#//opt/}" 2>/dev/null | awk 'END { print $1 }')"
free_mb="$(df --output=avail --block-size=1M /opt | awk 'NR == 2 { print $1 }')"
[ "$used_mb" -lt $((size_gb * 1024 / 2)) ] || fail "the brain's $used_mb MB need a volume of more than twice that"
[ "$free_mb" -ge $((size_gb * 1024 + 4096)) ] || fail "$free_mb MB free; needs $((size_gb * 1024 + 4096))"
if ! command -v mkfs.btrfs >/dev/null 2>&1 || ! command -v rsync >/dev/null 2>&1; then
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq btrfs-progs rsync >/dev/null
fi

mkdir "$before"
touch "$before/moving"
trap 'status=$?; trap - EXIT; echo "brain volume: failed; undoing" >&2; undo; ready || echo "brain volume: the brain is not ready" >&2; exit "$status"' EXIT
# Kamal's own lock: a deploy that starts now stops instead of joining in.
lock="$HOME/.kamal/lock-$service"
mkdir -p "$HOME/.kamal"
mkdir "$lock" 2>/dev/null || fail "a deploy holds $lock"
echo "$lock" >"$before/lock"
echo "$lock_details" >"$lock/details"
cp /etc/fstab "$before/fstab"

fallocate --length "\${size_gb}G" "$image"
mkfs.btrfs --quiet --nodiscard "$image"
mkdir -p "$volume"
mount -o loop,noatime,nodiscard "$image" "$volume"
btrfs subvolume create "$brain" >/dev/null
chmod 755 "$brain"

copy() {
  local name
  for name in "\${directories[@]}"; do
    mkdir -p "/opt/$name"
    rsync --archive --hard-links --acls --xattrs --numeric-ids --delete "$@" "/opt/$name/" "$brain/$name/" || [ "$?" -eq "$tolerated" ] || return 1
  done
}
# 24: files that vanished while the running brain was copied.
tolerated=24
copy
systemctl stop brains-health-watchdog.timer 2>/dev/null || true
echo "$containers" >"$before/containers"
stopped="$(date +%s)"
xargs docker stop --time 30 <"$before/containers" >/dev/null
# By content: a file written twice in one second can keep its size and time.
tolerated=0
copy --checksum
cp --preserve=all /opt/brain.yaml "$brain/brain.yaml"
sync --file-system "$volume"

for name in "\${directories[@]}"; do
  mv "/opt/$name" "$before/$name"
  mkdir "/opt/$name"
done
mv /opt/brain.yaml "$before/brain.yaml"
ln -s "$brain/brain.yaml" /opt/brain.yaml
mkdir -p /etc/systemd/system/fstrim.service.d /etc/systemd/system/docker.service.d
printf '[Service]\\nExecStartPost=/usr/bin/fallocate --length %sG %s\\n' "$size_gb" "$image" >"\${reserve_dropins[0]}"
printf '[Service]\\nExecStartPre=-/usr/bin/fallocate --length %sG %s\\n' "$size_gb" "$image" >"\${reserve_dropins[1]}"
chmod 644 "\${reserve_dropins[@]}"
configure_mounts "$image $volume btrfs loop,noatime,nodiscard,nofail 0 0"
for name in "\${directories[@]}"; do mount "/opt/$name"; done
on_volume || fail "the brain's directories are not on the new volume"
touch "$before/started"
sync "$before/started"
xargs docker start <"$before/containers" >/dev/null
ready || fail "the brain did not become ready on the new volume"

trap - EXIT
finish
echo "brain volume: moved; the brain was down for $(($(date +%s) - stopped)) seconds. The old directories are in $before"
`;
}

/** Runs as a systemd unit: a lost connection must not stop it halfway. */
export function buildMoveBrainVolumeCommand(sizeGb: number): string {
  if (!Number.isInteger(sizeGb) || sizeGb < 5 || sizeGb > 1000)
    throw new Error("BRAIN_VOLUME_SIZE_GB must be a whole number from 5");
  const script = `/usr/local/sbin/${UNIT}`;
  const encoded = Buffer.from(renderMoveBrainVolumeScript()).toString("base64");
  return `set -euo pipefail
! systemctl is-active --quiet ${UNIT} || { echo "brain volume: a move is already running" >&2; exit 1; }
printf '%s' '${encoded}' | base64 --decode >${script}
chmod 0700 ${script}
since="$(date '+%Y-%m-%d %H:%M:%S')"
status=0
systemd-run --quiet --collect --wait --unit=${UNIT} --setenv=HOME="$HOME" bash ${script} ${sizeGb} || status=$?
journalctl --unit=${UNIT} --since="$since" --output=cat --no-pager | grep '^brain volume:' || true
exit "$status"
`;
}

export async function moveBrainVolume(): Promise<void> {
  const command = buildMoveBrainVolumeCommand(
    Number(process.env["BRAIN_VOLUME_SIZE_GB"] ?? "10"),
  );
  const child = Bun.spawn(
    [
      "ssh",
      "-F",
      requireEnv("BRAIN_SSH_CONFIG"),
      `root@${requireEnv("SERVER_IP")}`,
      "bash -s",
    ],
    {
      stdin: new Blob([command]),
      stdout: "inherit",
      stderr: "inherit",
    },
  );
  const exitCode = await child.exited;
  if (exitCode !== 0)
    throw new Error(`Moving the brain volume failed with exit ${exitCode}`);
}

if (import.meta.main) {
  await moveBrainVolume();
}
