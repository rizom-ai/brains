import { dirname } from "node:path";
import { z } from "@brains/utils/zod";

/** Only these messages may be shown to the operator. Never wrap raw parser errors. */
export class RecoveryError extends Error {}

/** First offline drill: the standard local layout, with auth enabled. */
export const databases = {
  "data/brain.db": "entities",
  "data/brain-jobs.db": "job_queue",
  "data/conversations.db": "messages",
  "data/runtime-state.db": "runtime_state_records",
  "data/auth/auth.db": "passkey_credentials",
} as const;
export const requiredFiles: readonly string[] = [
  "brain.yaml",
  "package.json",
  "bun.lock",
  ...Object.keys(databases),
];
/**
 * The Matrix homeserver, as `/app/matrix` holds it: its configuration, with the
 * only copy of its secrets, and its database, with the files people sent.
 */
export const homeserver = {
  directory: "matrix",
  config: "matrix/tuwunel.toml",
  database: "matrix/db",
} as const;
export const trees: readonly string[] = [
  "brain-data",
  "src",
  "seed-content",
  homeserver.database,
];
/** What `brain assets:migrate` records of its runs, beside the database. */
export const migrationRecord = "binary-asset-migration.json";
export const optionalFiles: readonly string[] = [
  `data/${migrationRecord}`,
  "tsconfig.json",
  ".env.schema",
  ".gitignore",
  homeserver.config,
];
/**
 * What auth kept beside auth.db before the database took over. The brain never
 * reads these, and old brains still have them. They hold retired secrets, so
 * the backup leaves them out.
 */
const retiredAuthFiles: readonly string[] = [
  "a2a-peer-trust.json",
  "a2a-signing-key.jwk",
  "oauth-auth-codes.json",
  "oauth-clients.json",
  "oauth-passkeys.json",
  "oauth-refresh-tokens.json",
  "oauth-sessions.json",
  "oauth-setup-state.json",
  "oauth-signing-key.jwk",
].map((name) => `data/auth/${name}`);
/** Also a copy set aside, such as `oauth-passkeys.json.reset-20260718T141738`. */
export function isRetiredAuthFile(path: string): boolean {
  return retiredAuthFiles.some(
    (file) => path === file || path.startsWith(`${file}.`),
  );
}

const digest = z.string().regex(/^[a-f0-9]{64}$/);
const entryPath = z.string().refine((path) => {
  const parts = path.split("/");
  // Every other name is one the brain's file system takes, and so may a note's.
  if (
    parts.some(
      (part) => !part || part === "." || part === ".." || part.includes("\0"),
    )
  )
    return false;
  return (
    requiredFiles.includes(path) ||
    optionalFiles.includes(path) ||
    trees.some((tree) => path === tree || path.startsWith(`${tree}/`))
  );
});
const file: z.ZodObject<
  {
    path: z.ZodString;
    bytes: z.ZodNumber;
    sha256: z.ZodString;
    executable: z.ZodBoolean;
  },
  z.core.$strict
> = z.strictObject({
  path: entryPath,
  bytes: z.int().nonnegative(),
  sha256: digest,
  executable: z.boolean(),
});
export type BackupFile = z.output<typeof file>;
/**
 * Where the backup keeps a symbolic link as the link it is: in the content,
 * where the brain follows none. Elsewhere, and in Git's own files, something
 * would follow it.
 */
export function keepsLink(path: string): boolean {
  return (
    path.startsWith("brain-data/") && !/^brain-data\/\.git(\/|$)/.test(path)
  );
}
const link: z.ZodObject<
  { path: z.ZodString; target: z.ZodString },
  z.core.$strict
> = z.strictObject({
  path: entryPath.refine(keepsLink),
  target: z.string().min(1),
});
export type BackupLink = z.output<typeof link>;
export const rebuildInstruction =
  "Rebuild embeddings.db from entities with the original embedding model";
export const backupManifest: z.ZodObject<
  {
    version: z.ZodLiteral<1>;
    snapshotId: z.ZodUUID;
    domain: z.ZodOptional<z.ZodString>;
    capturedAt: z.ZodISODateTime;
    brainVersion: z.ZodString;
    backupKeyHash: z.ZodString;
    brainKeyHash: z.ZodString;
    migrations: z.ZodRecord<z.ZodString, z.ZodNumber>;
    rebuild: z.ZodLiteral<typeof rebuildInstruction>;
    directories: z.ZodArray<z.ZodString>;
    files: z.ZodArray<typeof file>;
    links: z.ZodOptional<z.ZodArray<typeof link>>;
  },
  z.core.$strict
> = z
  .strictObject({
    version: z.literal(1),
    snapshotId: z.uuid(),
    // Absent for a brain with no domain in brain.yaml; the key fingerprints
    // then identify it.
    domain: z.string().min(1).optional(),
    capturedAt: z.iso.datetime(),
    brainVersion: z.string().min(1),
    backupKeyHash: digest,
    brainKeyHash: digest,
    migrations: z.record(
      z.string().refine((path) => Object.hasOwn(databases, path)),
      z.int().positive(),
    ),
    rebuild: z.literal(rebuildInstruction),
    directories: z.array(entryPath),
    files: z.array(file),
    links: z.array(link).optional(),
  })
  .refine(({ files, directories, migrations, links = [] }) => {
    const paths = files.map((item) => item.path);
    const entries = [
      ...paths,
      ...directories,
      ...links.map(({ path }) => path),
    ];
    return (
      requiredFiles.every((path) => paths.includes(path)) &&
      directories.includes("brain-data") &&
      Object.keys(databases).every((path) => migrations[path] !== undefined) &&
      // So nothing is ever restored through a link.
      links.every(({ path }) => directories.includes(dirname(path))) &&
      new Set(entries).size === entries.length
    );
  });
export type BackupManifest = z.output<typeof backupManifest>;

/** Local interlock, not part of the archive or a credential. */
export const recoveryHold: z.ZodType<
  Pick<BackupManifest, "snapshotId" | "domain" | "brainVersion">
> = z.strictObject({
  snapshotId: backupManifest.shape.snapshotId,
  domain: backupManifest.shape.domain,
  brainVersion: backupManifest.shape.brainVersion,
});
