import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { CONFIG_FILE, readHomeserverSecrets } from "./homeserver-secrets";

const ADMIN_SECTION = "[global.admin]\n";

/**
 * What a homeserver does before it answers its first request on a database
 * put back from a backup:
 *
 * - Forget the one-time keys. Some were given out after the backup, and a key
 *   used twice makes a message unreadable. Every device puts new ones there.
 * - Sign every app out, as the brain does with its own sessions. Someone
 *   signed out after the backup must not be let in again. It also makes the
 *   apps read their rooms afresh: one that is ahead of the older database
 *   would pass over what is written until the database caught up.
 */
const FIRST_START = [
  "query raw clear onetimekeyid4225_otk --confirm",
  "query raw clear token_userdeviceid --confirm",
  "query raw clear userdeviceid_token --confirm",
];

/**
 * Only for a verified, offline restore in private staging. The brain writes
 * the configuration anew when it starts, without these commands, so they run
 * at the homeserver's first start and never again.
 */
export async function signOutRestoredHomeserver(
  dataDir: string,
): Promise<void> {
  if (!(await readHomeserverSecrets(dataDir)))
    throw new Error(`The restored homeserver has no ${CONFIG_FILE}`);
  const path = join(dataDir, CONFIG_FILE);
  const config = await readFile(path, "utf8");
  const [before, after] = config.includes(ADMIN_SECTION)
    ? config.split(ADMIN_SECTION, 2)
    : [`${config.trimEnd()}\n\n`, ""];
  await writeFile(
    path,
    `${before}${ADMIN_SECTION}execute = ${JSON.stringify(FIRST_START)}\n${after}`,
    { mode: 0o600 },
  );
}
