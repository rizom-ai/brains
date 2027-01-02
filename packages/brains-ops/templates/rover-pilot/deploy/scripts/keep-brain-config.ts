import { requireEnv } from "./helpers";
import { renderBrainToStopFunction } from "./predeploy-backup-remote-steps";

/**
 * Keeps the running brain's `brain.yaml` until it is known whether a deploy
 * replaced that brain. The server has one such file: a deploy overwrites it
 * before the new brain starts, and the old one reads it at its next restart.
 *
 * - Before a deploy, copies the file and the IDs of the brain's containers to
 *   `/opt/brain-before-deploy`, complete or not at all.
 * - `--settle`, after it: puts the file back unless a new container runs, and
 *   removes the copy. A brain that started while the new file was there starts
 *   once more, on its own.
 * - A copy that is still there is from a deploy whose runner was lost. The
 *   next one settles it first, so it never keeps the lost deploy's file.
 * - With the old and the new container both running, neither is taken for the
 *   brain: nothing changes, the copy stays, and the log says which to stop.
 */
export function renderKeepBrainConfigScript(): string {
  return `#!/usr/bin/env bash
set -euo pipefail
umask 077
service="$1"
mode="$2"
config="/opt/brain.yaml"
kept="/opt/brain-before-deploy"

containers() {
  docker ps --no-trunc --filter "label=service=$service" --filter label=role=web --format '{{.ID}}'
}
${renderBrainToStopFunction()}
settle() {
  local up old new id started uploaded
  [ -d "$kept" ] || return 0
  up="$(containers)"
  old="$(grep -xFf "$kept/containers" <<<"$up" || true)"
  new="$(grep -vxFf "$kept/containers" <<<"$up" || true)"
  if [ -n "$old" ] && [ -n "$new" ]; then
    echo "brain configuration: the old and the new brain both run, so brain.yaml stays as it is" >&2
    brain_to_stop $up >&2
    return 0
  fi
  if [ -z "$new" ] && ! cmp --quiet "$kept/brain.yaml" "$config"; then
    # Into the file that is there: a container has the file mounted, not its name.
    uploaded="$(stat --dereference --format %Y "$config")"
    cat "$kept/brain.yaml" >"$config"
    for id in $old; do
      # It reads the file while it starts, so it can have read the new one.
      started="$(date --date "$(docker inspect "$id" --format '{{.State.StartedAt}}')" +%s)"
      [ "$started" -lt "$((uploaded - 60))" ] || docker restart --time 30 "$id" >/dev/null
    done
    echo "brain configuration: the new brain does not run, so brain.yaml is the running brain's again"
  fi
  rm -rf "$kept"
}

settle
[ "$mode" = keep ] || exit 0
# Nothing to keep before the first deploy, which also installs Docker.
if [ -d "$kept" ] || [ ! -f "$config" ] || ! command -v docker >/dev/null 2>&1; then exit 0; fi
rm -rf "$kept.new"
mkdir "$kept.new"
cat "$config" >"$kept.new/brain.yaml"
containers >"$kept.new/containers"
mv "$kept.new" "$kept"
`;
}

export async function keepBrainConfig(mode: "keep" | "settle"): Promise<void> {
  const service = requireEnv("SERVICE_NAME");
  if (!/^[A-Za-z0-9._-]+$/.test(service))
    throw new Error("SERVICE_NAME contains unsupported characters");
  const child = Bun.spawn(
    [
      "ssh",
      "-F",
      requireEnv("BRAIN_SSH_CONFIG"),
      `${process.env["SSH_USER"] ?? "root"}@${requireEnv("SERVER_IP")}`,
      "bash",
      "-s",
      "--",
      service,
      mode,
    ],
    {
      stdin: new Blob([renderKeepBrainConfigScript()]),
      stdout: "inherit",
      stderr: "inherit",
    },
  );
  const exitCode = await child.exited;
  if (exitCode !== 0)
    throw new Error(`Keeping brain.yaml failed with exit ${exitCode}`);
}

if (import.meta.main) {
  await keepBrainConfig(process.argv.includes("--settle") ? "settle" : "keep");
}
