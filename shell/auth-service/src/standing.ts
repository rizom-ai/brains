import { access } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createSqliteClient } from "@brains/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import { principalFromUser } from "./principal";
import { authBrainAnchor, authUsers } from "./runtime-schema";

/** What somebody may do in this brain now. */
export interface PersonStanding {
  /** An active Admin. */
  admin: boolean;
  /** The person this brain belongs to. */
  owner: boolean;
  /** Whether it belongs to a person, not to a team or an organization. */
  personal: boolean;
}

/**
 * Read a person's standing from the brain's auth database, for a process of
 * the same brain that runs no auth service. It only reads: no migrations and
 * no new database. An answer that can't be read is an error, never "no".
 */
export async function readPersonStanding(
  storageDir: string,
  userId: string,
): Promise<PersonStanding> {
  const path = join(storageDir, "auth.db");
  // Opening a database that is not there would create it.
  await access(path);
  const client = createSqliteClient({ url: pathToFileURL(path).href });
  try {
    const db = drizzle(client);
    const [anchor] = await db.select().from(authBrainAnchor).limit(1);
    if (!anchor) throw new Error("Whom this brain belongs to is not known yet");
    const [user] = await db
      .select()
      .from(authUsers)
      .where(eq(authUsers.id, userId))
      .limit(1);
    const person = user && principalFromUser(user, anchor);
    return {
      admin: person?.status === "active" && person.permissionLevel === "admin",
      owner: person?.isAnchor ?? false,
      personal: anchor.kind === "person",
    };
  } finally {
    client.close();
  }
}
