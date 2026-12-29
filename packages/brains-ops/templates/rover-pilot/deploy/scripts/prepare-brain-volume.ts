import { requireEnv } from "./helpers";

/** Where the btrfs disk is mounted; its `brain` subvolume holds the brain. */
export const BRAIN_VOLUME_ROOT = "/opt/brain-volume";

/** Every durable directory kamal-deploy.yml mounts from `/opt`. */
export const BRAIN_VOLUME_DIRECTORIES = [
  "brain-data",
  "brain-runtime",
  "brain-state",
  "brain-config",
  "brain-matrix",
] as const;

/**
 * Shell: mount the volume with the given fstab line, and each directory at its
 * `/opt` path, now and at every boot, with Docker waiting for all of them.
 */
export const configureMountsShell: string = `configure_mounts() {
  local name unit
  {
    echo "$1"
    for name in "\${directories[@]}"; do
      echo "$brain/$name /opt/$name none bind,nofail,x-systemd.requires-mounts-for=$volume 0 0"
    done
  } >> /etc/fstab
  # The socket too: listening alone, it would keep every docker command waiting.
  for unit in docker.service docker.socket; do
    mkdir -p "/etc/systemd/system/$unit.d"
    {
      echo "[Unit]"
      echo "RequiresMountsFor=$volume \${directories[*]/#//opt/}"
    } > "/etc/systemd/system/$unit.d/brain-volume.conf"
  done
  systemctl daemon-reload
}`;

/**
 * Put a new server's durable directories in one btrfs subvolume on an empty
 * disk, each at the path a deploy already uses, so `brain backup --live` can
 * snapshot them at one moment.
 *
 * - Refuses a disk that holds anything, and a server that already has a brain.
 * - Running it again on a server it prepared changes nothing.
 * - A disk that does not mount leaves the server reachable (`nofail`) and
 *   Docker stopped: a brain must not start on the empty directories beneath.
 * - `brain.yaml` is a link, not a file: the predeploy backup reads an existing
 *   file as a brain without a runtime. The first deploy's copy creates it.
 */
export function renderPrepareBrainVolumeScript(): string {
  return `#!/usr/bin/env bash
set -euo pipefail
device="$1"
volume="${BRAIN_VOLUME_ROOT}"
brain="$volume/brain"
directories=(${BRAIN_VOLUME_DIRECTORIES.join(" ")})
fail() {
  echo "brain volume: $1" >&2
  exit 1
}
[ "$(id -u)" -eq 0 ] || fail "needs root"
[ -b "$device" ] || fail "$device is not a disk"

${configureMountsShell}

prepared() {
  local source uuid
  uuid="$(blkid -p -s UUID -o value "$device" 2>/dev/null)" || return 1
  source="$(findmnt -n -o UUID --mountpoint "$volume")" || return 1
  [ -n "$uuid" ] && [ "$source" = "$uuid" ] || return 1
  [ "$(readlink /opt/brain.yaml)" = "$brain/brain.yaml" ] || return 1
  local name
  for name in "\${directories[@]}"; do
    [ "/opt/$name" -ef "$brain/$name" ] || return 1
  done
}
if prepared; then
  echo "brain volume: already prepared"
  exit 0
fi

# Refuse before changing anything.
signatures="$(wipefs --noheadings "$device")" || fail "cannot read $device"
[ -z "$signatures" ] || fail "$device is not empty"
[ "$(lsblk --noheadings --output NAME "$device" | wc -l)" -eq 1 ] || fail "$device has partitions"
if command -v docker >/dev/null 2>&1; then
  containers="$(docker ps --all --quiet)" || fail "cannot ask Docker for containers"
  [ -z "$containers" ] || fail "this server already runs containers"
fi
for path in "$volume" "\${directories[@]/#//opt/}"; do
  [ ! -L "$path" ] || fail "$path is a link"
  [ ! -e "$path" ] || [ -z "$(ls -A "$path")" ] || fail "$path is not empty"
done
[ ! -e /opt/brain.yaml ] && [ ! -L /opt/brain.yaml ] || fail "/opt/brain.yaml exists"
! grep -q "$volume" /etc/fstab || fail "/etc/fstab already names $volume"

if ! command -v mkfs.btrfs >/dev/null 2>&1; then
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq btrfs-progs >/dev/null
fi
mkfs.btrfs --quiet "$device"
uuid="$(blkid -p -s UUID -o value "$device")"

mkdir -p "$volume" "\${directories[@]/#//opt/}"
configure_mounts "UUID=$uuid $volume btrfs noatime,nofail,x-systemd.device-timeout=30s 0 0"

mount "$volume"
btrfs subvolume create "$brain" >/dev/null
for name in "\${directories[@]}"; do
  mkdir "$brain/$name"
  mount "/opt/$name"
done
ln -s "$brain/brain.yaml" /opt/brain.yaml
prepared || fail "the new volume is not in place"
echo "brain volume: prepared on $device"
`;
}

export async function prepareBrainVolume(): Promise<void> {
  const device = requireEnv("BRAIN_VOLUME_DEVICE");
  // The provider's stable name for one disk; /dev/sdb can change on a reboot.
  if (!/^\/dev\/disk\/by-id\/[A-Za-z0-9._-]+$/.test(device))
    throw new Error("BRAIN_VOLUME_DEVICE must be a /dev/disk/by-id/ path");
  const child = Bun.spawn(
    [
      "ssh",
      "-F",
      requireEnv("BRAIN_SSH_CONFIG"),
      `root@${requireEnv("SERVER_IP")}`,
      "bash",
      "-s",
      "--",
      device,
    ],
    {
      stdin: new Blob([renderPrepareBrainVolumeScript()]),
      stdout: "inherit",
      stderr: "inherit",
    },
  );
  const exitCode = await child.exited;
  if (exitCode !== 0)
    throw new Error(`Preparing the brain volume failed with exit ${exitCode}`);
}

if (import.meta.main) {
  await prepareBrainVolume();
}
