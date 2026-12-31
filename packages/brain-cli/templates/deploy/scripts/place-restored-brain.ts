import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { requireEnv } from "./helpers";
import { RESTORED_RECORD } from "./predeploy-backup-remote-steps";
import { BRAIN_VOLUME_DIRECTORIES } from "./prepare-brain-volume";

const CHECKSUMS = "brain-restored.sha256";

/** Where `config/deploy.yml` mounts each part of the standard local layout. */
const placement = [
  ["data/auth", "brain-runtime/auth"],
  ["data", "brain-state"],
  ["brain-data", "brain-data"],
  ["matrix", "brain-matrix"],
] as const;

/** What an archive holds; a brain without a homeserver has no `matrix`. */
async function restoredTrees(restored: string): Promise<string[]> {
  const present = await readdir(restored);
  return ["data", "brain-data", "matrix"].filter((tree) =>
    present.includes(tree),
  );
}

/**
 * Unpacks what a restore left into the directories a deploy mounts, from a tar
 * archive on stdin, on a server that never ran a brain.
 *
 * - Refuses a server with containers or data, before it changes anything.
 * - Checks every file it unpacked, and removes them all if one is wrong.
 * - `brain.yaml` is not placed: each deploy copies the repository's.
 * - Leaves the list of files, so the first deploy knows this data. Without the
 *   homeserver's: it starts before the brain does, also in a deploy that then
 *   fails, and changes its own files.
 */
export function renderPlaceRestoredBrainScript(hostRoot = "/opt"): string {
  const transform = placement
    .map(([from, to]) => `s#^${from}\\(/\\|$\\)#${to}\\1#`)
    .join(";");
  return `set -euo pipefail
root='${hostRoot}'
directories=(${BRAIN_VOLUME_DIRECTORIES.join(" ")})
fail() {
  echo "restored brain: $1" >&2
  exit 1
}
[ "$(id -u)" -eq 0 ] || fail "needs root"
if command -v docker >/dev/null 2>&1; then
  containers="$(docker ps --all --quiet)" || fail "cannot ask Docker for containers"
  [ -z "$containers" ] || fail "this server already runs containers"
fi
for name in "\${directories[@]}"; do
  path="$root/$name"
  [ ! -L "$path" ] || fail "$path is a link"
  [ ! -e "$path" ] || [ -z "$(ls -A "$path")" ] || fail "$path is not empty"
done

undo() {
  local name
  rm -f "$root/${CHECKSUMS}"
  for name in "\${directories[@]}"; do
    find "$root/$name" -mindepth 1 -delete
  done
}
trap 'status=$?; [ "$status" -eq 0 ] || { echo "restored brain: failed; removing what was placed" >&2; undo; }' EXIT
mkdir -p "\${directories[@]/#/$root/}"
tar --extract --file=- --directory="$root" --no-same-owner --no-overwrite-dir --transform='flags=r;${transform}'
cd "$root"
sha256sum --check --quiet --strict '${CHECKSUMS}' || fail "a file did not arrive whole"
count="$(grep -vc '^#' '${CHECKSUMS}')"
install -d -m 700 "$(dirname '${RESTORED_RECORD}')"
grep -v '^[0-9a-f]*  brain-matrix/' '${CHECKSUMS}' >'${RESTORED_RECORD}'
rm '${CHECKSUMS}'
echo "restored brain: placed $count files; nothing was started"
`;
}

async function pinnedVersion(directory: string): Promise<unknown> {
  const manifest: unknown = await Bun.file(
    join(directory, "package.json"),
  ).json();
  const dependencies =
    manifest && typeof manifest === "object" && "dependencies" in manifest
      ? manifest.dependencies
      : undefined;
  return dependencies &&
    typeof dependencies === "object" &&
    "@rizom/brain" in dependencies
    ? dependencies["@rizom/brain"]
    : undefined;
}

/** Which recovery point `brain restore` made this directory from. */
async function recoveryPoint(directory: string): Promise<string> {
  const point: unknown = await Bun.file(
    join(directory, "recovery-point.json"),
  ).json();
  const id =
    point && typeof point === "object" && "snapshotId" in point
      ? point.snapshotId
      : undefined;
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id))
    throw new Error(`${directory}/recovery-point.json names no recovery point`);
  return id;
}

async function checksum(path: string): Promise<string> {
  const hash = new Bun.CryptoHasher("sha256");
  for await (const chunk of Bun.file(path).stream()) hash.update(chunk);
  return hash.digest("hex");
}

/** One `sha256sum --check` line for each file, by its path on the server. */
async function checksums(restored: string): Promise<string> {
  const files = (
    await Promise.all(
      (await restoredTrees(restored)).map(async (tree) =>
        (
          await readdir(join(restored, tree), {
            recursive: true,
            withFileTypes: true,
          })
        )
          .filter((entry) => entry.isFile())
          .map((entry) =>
            join(entry.parentPath, entry.name).slice(
              join(restored, "/").length,
            ),
          ),
      ),
    )
  ).flat();
  // One at a time: a content repository can hold thousands of objects.
  const lines = await files.reduce<Promise<string[]>>(async (earlier, path) => {
    const done = await earlier;
    const [from, to] = placement.find(([tree]) =>
      path.startsWith(`${tree}/`),
    ) ?? ["", ""];
    done.push(
      `${await checksum(join(restored, path))}  ${to}${path.slice(from.length)}\n`,
    );
    return done;
  }, Promise.resolve([]));
  return lines.join("");
}

/**
 * Put a brain that `brain restore` rebuilt here onto a new server, before its
 * first deploy. Run it from the instance repository.
 */
export async function placeRestoredBrain({
  env = process.env,
  instanceDir = process.cwd(),
  hostRoot,
}: {
  env?: NodeJS.ProcessEnv;
  instanceDir?: string;
  hostRoot?: string;
} = {}): Promise<void> {
  const setting = (name: string): string => env[name] ?? requireEnv(name);
  const restored = setting("RESTORED_BRAIN");
  const has = (path: string): Promise<boolean> =>
    stat(join(restored, path)).then(
      () => true,
      () => false,
    );
  const missing = (
    await Promise.all(
      [
        "brain-data",
        "data/brain.db",
        "data/auth/auth.db",
        "package.json",
        "recovery-point.json",
      ].map(async (path) => ((await has(path)) ? [] : [path])),
    )
  ).flat();
  if (missing.length > 0)
    throw new Error(
      `${restored} is not a brain that "brain restore" left: ${missing.join(", ")} is missing`,
    );
  // The deployed brain would refuse to start, and nothing there releases it.
  if (await has("data/restore-hold.json"))
    throw new Error(
      `${restored} is on recovery hold. Review it and run "brain recovery approve" there first`,
    );
  const [captured, deployed] = await Promise.all([
    pinnedVersion(restored),
    pinnedVersion(instanceDir),
  ]);
  if (captured !== deployed)
    throw new Error(
      `The recovery point is of @rizom/brain ${String(captured)}, but this repository deploys ${String(deployed)}. Deploy ${String(captured)} first and upgrade afterwards`,
    );

  const work = await mkdtemp(join(tmpdir(), "brain-restored-"));
  try {
    await Bun.write(
      join(work, CHECKSUMS),
      `# ${await recoveryPoint(restored)}\n${await checksums(restored)}`,
    );
    const archive = Bun.spawn(
      [
        "tar",
        "-cf",
        "-",
        "-C",
        work,
        CHECKSUMS,
        "-C",
        restored,
        ...(await restoredTrees(restored)),
      ],
      {
        // macOS would add a file of attributes beside each file.
        env: { ...env, COPYFILE_DISABLE: "1" },
        stdout: "pipe",
        stderr: "inherit",
      },
    );
    const script = Buffer.from(
      renderPlaceRestoredBrainScript(hostRoot),
    ).toString("base64");
    const child = Bun.spawn(
      [
        "ssh",
        "-F",
        setting("BRAIN_SSH_CONFIG"),
        `root@${setting("SERVER_IP")}`,
        `bash -c "$(printf %s '${script}' | base64 --decode)"`,
      ],
      { env, stdin: archive.stdout, stdout: "inherit", stderr: "inherit" },
    );
    const exitCode = await child.exited;
    if (exitCode !== 0)
      throw new Error(
        `Placing the restored brain failed with exit ${exitCode}`,
      );
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  await placeRestoredBrain();
}
