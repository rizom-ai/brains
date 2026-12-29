import { migrate } from "drizzle-orm/libsql/migrator";
import { ConsoleLogger, type Logger } from "@brains/utils/logger";
import {
  applySqlitePragmas,
  createSqliteDatabase,
  type PragmaClient,
} from "./sqlite";

export interface PackageMigrationOptions {
  /** Human label used for log context, e.g. "job-queue". */
  label: string;
  /** Database connection config. */
  config: {
    url: string;
    authToken?: string | undefined;
  };
  /** Drizzle schema tables for this database. */
  schema: Record<string, unknown>;
  /** Absolute path to the drizzle migrations folder. */
  migrationsFolder: string;
  /** Environment variable consulted when config has no explicit token. */
  authTokenEnv?: string | undefined;
  logger?: Logger | undefined;
  /**
   * Runs after migrations, before the client closes — for schema objects
   * drizzle does not manage (entity-service's FTS5 virtual table).
   */
  afterMigrate?: ((client: PragmaClient) => Promise<void>) | undefined;
}

/**
 * Run a package's drizzle migrations: connect, apply concurrency pragmas,
 * migrate, run any post-migration hook, and always close the client.
 */
export async function runPackageMigrations(
  options: PackageMigrationOptions,
): Promise<void> {
  const { label, config, schema, migrationsFolder, afterMigrate } = options;
  const context = `${label}-migrate`;
  const log =
    options.logger?.child(context) ??
    ConsoleLogger.getInstance().child(context);

  const { db, client, url } = createSqliteDatabase({
    url: config.url,
    schema,
    authToken: config.authToken,
    authTokenEnv: options.authTokenEnv,
  });

  log.debug(`Running ${label} migrations...`);

  try {
    // Pragmas first so the migration itself benefits from the busy timeout.
    await applySqlitePragmas(client, url);
    await migrate(db, { migrationsFolder });
    await afterMigrate?.(client);

    log.debug(`${label} migrations completed successfully`);
  } catch (error) {
    log.error(`${label} migration failed:`, error);
    throw error;
  } finally {
    client.close();
  }
}

/**
 * Resolve a package's migrations folder, accounting for bundled dist builds
 * where migrations are copied into the bundle's `dist/migrations`. A bundled
 * module may be an entry in `dist` or a chunk below it, so the folder is found
 * from the `dist` directory rather than beside the module.
 */
export function resolveMigrationsFolder(
  moduleUrl: string,
  bundledSubpath: string,
): string {
  const distSegment = "/dist/";
  const distIndex = moduleUrl.lastIndexOf(distSegment);
  // A path the file system reads: not a URL's pathname, which keeps %20
  // and, on Windows, a slash before the drive.
  return pathOf(
    distIndex >= 0
      ? new URL(
          `migrations/${bundledSubpath}`,
          moduleUrl.slice(0, distIndex + distSegment.length),
        )
      : new URL("../drizzle", moduleUrl),
  );
}

/**
 * A file URL as a path: decoded, and on Windows without the slash before the
 * drive. Not node:url's fileURLToPath, which a browser bundle that takes this
 * module in has no polyfill for.
 */
function pathOf(url: URL): string {
  const path = decodeURIComponent(url.pathname);
  return /^\/[A-Za-z]:\//.test(path) ? path.slice(1) : path;
}

/**
 * Guard for the migrate entrypoints: migrations run from app contexts, never
 * by executing a package's migrate module directly.
 */
export function refuseDirectMigrationRun(): never {
  console.error("Migration scripts should not be run directly.");
  console.error(
    "Please use your app's migration script instead (e.g., bun run scripts/migrate.ts)",
  );
  process.exit(1);
}
