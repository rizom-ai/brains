import { S3Client } from "bun";
import { RecoveryError } from "./backup-manifest";

/** The part of an S3 bucket a backup needs. It never deletes or replaces. */
export interface BackupBucket {
  /** The object, or undefined when the bucket has none by that name. */
  get: (key: string) => Promise<string | undefined>;
  put: (key: string, body: string) => Promise<void>;
  list: (prefix: string) => Promise<string[]>;
}

const settings = [
  "BRAIN_BACKUP_S3_ENDPOINT",
  "BRAIN_BACKUP_S3_BUCKET",
  "BRAIN_BACKUP_S3_ACCESS_KEY_ID",
  "BRAIN_BACKUP_S3_SECRET_ACCESS_KEY",
] as const;

/** One brain's private bucket on R2 or any other S3 service. */
export function s3Bucket(env: NodeJS.ProcessEnv): BackupBucket {
  const missing = settings.filter((name) => !env[name]);
  if (missing.length)
    throw new RecoveryError(`Set ${missing.join(", ")} for one S3 bucket.`);
  const [endpoint = "", bucket = "", accessKeyId = "", secretAccessKey = ""] =
    settings.map((name) => env[name]);
  const url = URL.parse(endpoint);
  if (
    url?.protocol !== "https:" &&
    !(url?.protocol === "http:" && url.hostname === "127.0.0.1")
  )
    throw new RecoveryError("BRAIN_BACKUP_S3_ENDPOINT must be an https URL.");
  const client = new S3Client({
    endpoint,
    bucket,
    accessKeyId,
    secretAccessKey,
    region: env["BRAIN_BACKUP_S3_REGION"] ?? "auto",
  });
  const list = async (
    prefix: string,
    continuationToken?: string,
  ): Promise<string[]> => {
    const page = await client.list({
      prefix,
      ...(continuationToken ? { continuationToken } : {}),
    });
    const keys = (page.contents ?? []).map(({ key }) => key);
    return page.isTruncated && page.nextContinuationToken
      ? [...keys, ...(await list(prefix, page.nextContinuationToken))]
      : keys;
  };
  return {
    get: async (key): Promise<string | undefined> => {
      try {
        return await client.file(key).text();
      } catch (error) {
        if (
          error instanceof Error &&
          "code" in error &&
          error.code === "NoSuchKey"
        )
          return undefined;
        throw error;
      }
    },
    put: async (key, body): Promise<void> => {
      await client.write(key, body, { type: "application/octet-stream" });
    },
    list: (prefix) => list(prefix),
  };
}
