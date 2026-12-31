import { requireEnv } from "./helpers";

/** Where the homeserver keeps its data on the server. */
const HOMESERVER_DIR = "/opt/brain-matrix";

/**
 * Puts the homeserver's last backup back, with the files people sent. The
 * database it replaces is kept beside it, and comes back when the restore
 * fails. The one-time keys in a backup may have been given out since, and a
 * key used twice makes a message unreadable, so they are cleared: each of
 * people's devices puts new ones there as it connects. The sign-ins go too:
 * an app that is ahead of the backup would pass over what is written next.
 * People sign in again, and the brain is restarted so that its bot does.
 */
export function buildHomeserverRestoreScript(
  serviceName: string,
  dir: string = HOMESERVER_DIR,
): string {
  return `#!/usr/bin/env bash
set -euo pipefail

homeserver="${serviceName}-matrix"
dir="${dir}"
if ! find "$dir/backup/meta" -maxdepth 1 -type f 2>/dev/null | grep -q .; then
  echo "There is no homeserver backup in $dir/backup" >&2
  exit 1
fi
if [ ! -f "$dir/tuwunel.toml" ]; then
  echo "$dir/tuwunel.toml is missing: it holds the secrets this backup needs" >&2
  exit 1
fi
image="$(docker inspect --format '{{.Config.Image}}' "$homeserver")"
user="$(docker inspect --format '{{.Config.User}}' "$homeserver")"
docker stop "$homeserver" >/dev/null

replaced="$dir/db.replaced-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$dir/db"
mv "$dir/db" "$replaced"
put_back() {
  echo "The restore failed; the homeserver runs on the database it had." >&2
  rm -rf "$dir/db"
  mv "$replaced" "$dir/db"
  docker start "$homeserver" >/dev/null
}
trap put_back ERR

mkdir "$dir/db"
chown --reference="$replaced" "$dir/db"
chmod --reference="$replaced" "$dir/db"
# Files are written once and never changed, so a second name is a copy.
for media in "$dir/backup-media" "$replaced/media"; do
  if [ -d "$media" ]; then
    mkdir -p "$dir/db/media"
    cp -alf "$media/." "$dir/db/media/"
  fi
done
docker run --rm --network none \${user:+--user "$user"} \\
  --volume "$dir:/data" --env TUWUNEL_CONFIG=/data/tuwunel.toml "$image" \\
  --restore-backup --maintenance \\
  --execute "query raw clear onetimekeyid4225_otk --confirm" \\
  --execute "query raw clear token_userdeviceid --confirm" \\
  --execute "query raw clear userdeviceid_token --confirm" \\
  --execute "server shutdown"
trap - ERR
docker start "$homeserver" >/dev/null
echo "Restored the homeserver. What it ran on before is in $replaced; remove it once people have signed in again, and read and write."
docker ps --quiet --filter "label=service=${serviceName}" --filter label=role=web |
  xargs -r docker restart >/dev/null
`;
}

export async function restoreHomeserver(): Promise<void> {
  const serverIp = requireEnv("SERVER_IP");
  const sshUser = requireEnv("SSH_USER").trim();
  const serviceName = requireEnv("SERVICE_NAME").trim();
  if (!sshUser) throw new Error("Missing SSH_USER");
  const child = Bun.spawn(
    [
      "ssh",
      "-F",
      requireEnv("BRAIN_SSH_CONFIG"),
      `${sshUser}@${serverIp}`,
      "bash -s",
    ],
    {
      stdin: new Blob([buildHomeserverRestoreScript(serviceName)]),
      stdout: "inherit",
      stderr: "inherit",
    },
  );
  const exitCode = await child.exited;
  if (exitCode !== 0) {
    throw new Error(`Restoring the homeserver failed with exit ${exitCode}`);
  }
}

if (import.meta.main) {
  await restoreHomeserver();
}
