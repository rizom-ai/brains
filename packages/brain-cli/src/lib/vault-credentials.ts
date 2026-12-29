import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { z } from "@brains/utils/zod";

/** A brain's app password, as Studio's Drive section makes it. */
export interface VaultLogin {
  username: string;
  password: string;
}

const loginSchema = z.object({ username: z.string(), password: z.string() });

/** App passwords by brain address, as the drive's address. */
const credentialsSchema = z.record(z.string(), loginSchema);

/** Where `brain vault` keeps app passwords: in the person's config folder. */
export function defaultCredentialsFile(
  env: Record<string, string | undefined>,
): string {
  // An empty value is no value, as the XDG spec has it.
  const named = env["XDG_CONFIG_HOME"];
  const config =
    named !== undefined && named !== "" ? named : join(homedir(), ".config");
  return join(config, "rizom-brain", "credentials.json");
}

async function readAll(file: string): Promise<Record<string, VaultLogin>> {
  try {
    const parsed = credentialsSchema.safeParse(
      JSON.parse(await readFile(file, "utf8")),
    );
    return parsed.success ? parsed.data : {};
  } catch {
    // No file yet, or one that cannot be read: no app password is kept.
    return {};
  }
}

/** The app password kept for a brain, or nothing. */
export async function loadLogin(
  file: string,
  origin: string,
): Promise<VaultLogin | undefined> {
  return (await readAll(file))[origin];
}

/** Keep a brain's app password, readable by the person only. */
export async function saveLogin(
  file: string,
  origin: string,
  login: VaultLogin,
): Promise<void> {
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  const all = { ...(await readAll(file)), [origin]: login };
  await writeFile(file, `${JSON.stringify(all, null, 2)}\n`, { mode: 0o600 });
  // A file that was there before keeps its mode on a write.
  await chmod(file, 0o600);
}
