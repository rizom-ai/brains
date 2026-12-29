import { hetznerRequest, waitForHetzner } from "@brains/deploy-support";
import type { FetchLike } from "@brains/utils/fetch-like";
import { isRecord } from "@brains/utils/is-record";

/** How long offboarding keeps a brain's final backup. */
export const OFFBOARD_BACKUP_RETENTION_DAYS = 30;

/** What anyone restoring a final backup must do, since the brain starts on boot. */
export const OFFBOARD_RESTORE_RULE =
  "Restore it only without public networking or behind a deny-all firewall: the brain starts on boot.";

/** The server a final backup is taken of. */
export interface OffboardBackupSubject {
  handle: string;
  instanceName: string;
  serverId: number;
}

export interface OffboardBackup {
  id: string;
  handle: string;
  serverId: number;
  /** The day (YYYY-MM-DD, UTC) from which the backup is deleted. */
  deleteAfter: string;
  /** Where it is, as the operator reads it: "Hetzner image 123". */
  location: string;
}

/**
 * Where offboarding keeps a brain's final backup until it expires. The interim
 * store is a Hetzner image of the stopped server; the encrypted off-server
 * backup in docs/plans/brain-backup-and-recovery.md replaces it.
 */
export interface OffboardBackupStore {
  /** What a backup taken now is, for the plan: "Hetzner image". */
  kind: string;
  /** This server's finished backup taken last, so a rerun does not take another. */
  find(subject: OffboardBackupSubject): Promise<OffboardBackup | undefined>;
  /**
   * Whether the server ran, or may have, since the backup was taken: what it
   * wrote then is in no backup. False only when it is known to have stayed off.
   */
  ranSince(
    subject: OffboardBackupSubject,
    backup: OffboardBackup,
  ): Promise<boolean>;
  /** Stops the server and keeps a backup of it. Throws having deleted nothing. */
  capture(
    subject: OffboardBackupSubject,
    deleteAfter: string,
  ): Promise<OffboardBackup>;
  /** Every backup whose deletion day has come. */
  expired(today: string): Promise<OffboardBackup[]>;
  remove(backup: OffboardBackup): Promise<void>;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const HANDLE_LABEL = "brains-offboard-handle";
const SERVER_LABEL = "brains-offboard-server";
const DELETE_AFTER_LABEL = "brains-offboard-delete-after";
/** The server actions that leave a stopped server stopped; any other may start it. */
const LEAVES_STOPPED = new Set([
  "create_image",
  "shutdown_server",
  "stop_server",
]);

/** The UTC day of an instant. */
export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** The day a backup taken now is deleted. */
export function deletionDate(
  now: Date,
  days: number = OFFBOARD_BACKUP_RETENTION_DAYS,
): string {
  return utcDay(new Date(now.getTime() + days * 86_400_000));
}

export interface PruneOffboardBackupsOptions {
  backups: OffboardBackupStore;
  now?: (() => Date) | undefined;
  dryRun?: boolean | undefined;
  logger?: ((message: string) => void) | undefined;
}

/** Deletes every expired final backup, or in a dry run names them. */
export async function pruneOffboardBackups(
  options: PruneOffboardBackupsOptions,
): Promise<OffboardBackup[]> {
  const logger = options.logger ?? console.info;
  const today = utcDay((options.now ?? ((): Date => new Date()))());
  const expired = await options.backups.expired(today);
  for (const backup of expired) {
    const named = `${backup.location} (${backup.handle}, due ${backup.deleteAfter})`;
    if (options.dryRun) {
      logger(`Would delete expired offboard backup ${named}`);
      continue;
    }
    await options.backups.remove(backup);
    logger(`Deleted expired offboard backup ${named}`);
  }
  return expired;
}

export interface HetznerImageBackupOptions {
  token: string;
  fetchImpl?: FetchLike | undefined;
  /** Between provider polls; defaults to 5 seconds. */
  intervalMs?: number | undefined;
  /** How long a graceful shutdown may take; defaults to 5 minutes. */
  shutdownTimeoutMs?: number | undefined;
  /** How long the image may take to become available; defaults to 3 hours. */
  imageTimeoutMs?: number | undefined;
}

interface HetznerImage {
  status: string;
  /** When it was made, in milliseconds; NaN when the provider does not say. */
  created: number;
  backup: OffboardBackup;
}

/** Final backups kept as Hetzner snapshot images, labeled with their deletion day. */
export function createHetznerImageBackups(
  options: HetznerImageBackupOptions,
): OffboardBackupStore {
  const connection = {
    token: options.token,
    ...(options.fetchImpl ? { fetch: options.fetchImpl } : {}),
  };
  const intervalMs = options.intervalMs ?? 5_000;

  /** Every item of a list the provider answers in pages. */
  const listAll = async (
    path: string,
    key: string,
    query: Record<string, string>,
    failure: string,
    page = 1,
  ): Promise<unknown[]> => {
    const payload = await hetznerRequest(
      connection,
      `${path}?${new URLSearchParams({ ...query, per_page: "50", page: String(page) })}`,
      { failure: `${failure} failed`, timeoutMs: 15_000 },
    );
    const items = isRecord(payload) ? payload[key] : undefined;
    if (!isRecord(payload) || !Array.isArray(items))
      throw new Error(`${failure} returned an invalid payload`);
    const next = nextPage(payload);
    return next !== undefined && next > page
      ? [...items, ...(await listAll(path, key, query, failure, next))]
      : items;
  };

  const listImages = async (selector: string): Promise<HetznerImage[]> =>
    (
      await listAll(
        "images",
        "images",
        { type: "snapshot", label_selector: selector },
        "Hetzner image lookup",
      )
    ).flatMap((value) => {
      const image = readImage(value);
      return image ? [image] : [];
    });

  const getImage = async (id: string): Promise<HetznerImage> => {
    const payload = await hetznerRequest(connection, `images/${id}`, {
      failure: `Hetzner image ${id} lookup failed`,
      timeoutMs: 15_000,
    });
    const image = isRecord(payload) ? readImage(payload["image"]) : undefined;
    if (!image)
      throw new Error(`Hetzner image ${id} is not an offboard backup`);
    return image;
  };

  const untilAvailable = async (image: HetznerImage): Promise<OffboardBackup> =>
    (
      await waitForHetzner(image, {
        next: () => getImage(image.backup.id),
        ready: (state) => {
          if (state.status === "available") return true;
          if (state.status !== "creating")
            throw new Error(
              `${state.backup.location} is ${state.status}; nothing was deleted`,
            );
          return false;
        },
        until: Date.now() + (options.imageTimeoutMs ?? 3 * 3_600_000),
        expired: (state) =>
          `${state.backup.location} was still ${state.status} at the deadline; nothing was deleted`,
        intervalMs,
      })
    ).backup;

  const serverStatus = async (serverId: number): Promise<string> => {
    const payload = await hetznerRequest(connection, `servers/${serverId}`, {
      failure: "Hetzner server lookup failed",
      timeoutMs: 15_000,
    });
    const server = isRecord(payload) ? payload["server"] : undefined;
    const status = isRecord(server) ? server["status"] : undefined;
    if (typeof status !== "string")
      throw new Error("Hetzner server lookup returned an invalid payload");
    return status;
  };

  /** What was done to the server, and when; a time that cannot be read is NaN. */
  const serverActions = async (
    serverId: number,
  ): Promise<{ command: string; started: number }[]> =>
    (
      await listAll(
        `servers/${serverId}/actions`,
        "actions",
        {},
        "Hetzner action lookup",
      )
    ).map((value) => {
      const action = isRecord(value) ? value : {};
      return {
        command: String(action["command"]),
        started: Date.parse(String(action["started"])),
      };
    });

  return {
    kind: "Hetzner image",
    async find(subject): Promise<OffboardBackup | undefined> {
      // The image taken last: one it replaced stays until it is pruned.
      const [latest] = (await listImages(`${SERVER_LABEL}=${subject.serverId}`))
        .filter(
          ({ backup, status }) =>
            backup.handle === subject.handle &&
            backup.serverId === subject.serverId &&
            (status === "available" || status === "creating"),
        )
        .sort(
          (left, right) =>
            right.backup.deleteAfter.localeCompare(left.backup.deleteAfter) ||
            (right.created || 0) - (left.created || 0) ||
            Number(right.status === "available") -
              Number(left.status === "available"),
        );
      if (!latest) return undefined;
      return latest.status === "available"
        ? latest.backup
        : untilAvailable(latest);
    },

    async ranSince({ serverId }, backup): Promise<boolean> {
      if ((await serverStatus(serverId)) !== "off") return true;
      const { created } = await getImage(backup.id);
      const actions = await serverActions(serverId);
      // Told only when what was done reaches back to before the backup.
      const told = actions.some(({ started }) => started <= created);
      return (
        !told ||
        !actions.every(
          ({ command, started }) =>
            started < created || LEAVES_STOPPED.has(command),
        )
      );
    },

    async capture(subject, deleteAfter): Promise<OffboardBackup> {
      if (!DAY.test(deleteAfter))
        throw new Error("A backup's deletion day must be YYYY-MM-DD");
      const { serverId, instanceName, handle } = subject;
      const status = await serverStatus(serverId);
      if (status !== "off") {
        await hetznerRequest(
          connection,
          `servers/${serverId}/actions/shutdown`,
          {
            method: "POST",
            failure: `Hetzner shutdown of ${instanceName} failed`,
            timeoutMs: 15_000,
          },
        );
        await waitForHetzner(status, {
          next: () => serverStatus(serverId),
          ready: (state) => state === "off",
          until: Date.now() + (options.shutdownTimeoutMs ?? 5 * 60_000),
          expired: (state) =>
            `${instanceName} did not power off (still ${state}); nothing was deleted. Check the server and rerun.`,
          intervalMs,
        });
      }
      const payload = await hetznerRequest(
        connection,
        `servers/${serverId}/actions/create_image`,
        {
          method: "POST",
          body: {
            type: "snapshot",
            description: `Final backup of ${instanceName} (server ${serverId}), offboarded. Deleted after ${deleteAfter}. ${OFFBOARD_RESTORE_RULE}`,
            labels: {
              [HANDLE_LABEL]: handle,
              [SERVER_LABEL]: String(serverId),
              [DELETE_AFTER_LABEL]: deleteAfter,
            },
          },
          failure: `Hetzner image creation for ${instanceName} failed`,
          timeoutMs: 30_000,
        },
      );
      const image = isRecord(payload) ? readImage(payload["image"]) : undefined;
      if (!image)
        throw new Error(
          `Hetzner image creation for ${instanceName} returned an invalid payload`,
        );
      const backup = await untilAvailable(image);
      if ((await serverStatus(serverId)) !== "off")
        throw new Error(
          `${instanceName} was started while ${backup.location} was made; nothing was deleted. Rerun to take another.`,
        );
      return backup;
    },

    async expired(today): Promise<OffboardBackup[]> {
      return (await listImages(DELETE_AFTER_LABEL))
        .map(({ backup }) => backup)
        .filter((backup) => backup.deleteAfter <= today);
    },

    async remove(backup): Promise<void> {
      await hetznerRequest(connection, `images/${backup.id}`, {
        method: "DELETE",
        failure: `Deleting ${backup.location} failed`,
        allowEmpty: true,
        allowNotFound: true,
        timeoutMs: 15_000,
      });
    },
  };
}

/** An image offboarding labeled; anything else (or a malformed label) is not one. */
function readImage(value: unknown): HetznerImage | undefined {
  if (!isRecord(value) || !isRecord(value["labels"])) return undefined;
  const { id, status, labels } = value;
  const handle = labels[HANDLE_LABEL];
  const serverId = Number(labels[SERVER_LABEL]);
  const deleteAfter = labels[DELETE_AFTER_LABEL];
  if (
    typeof id !== "number" ||
    typeof status !== "string" ||
    typeof handle !== "string" ||
    !Number.isSafeInteger(serverId) ||
    typeof deleteAfter !== "string" ||
    !DAY.test(deleteAfter)
  )
    return undefined;
  return {
    status,
    created: Date.parse(String(value["created"])),
    backup: {
      id: String(id),
      handle,
      serverId,
      deleteAfter,
      location: `Hetzner image ${id}`,
    },
  };
}

function nextPage(payload: Record<string, unknown>): number | undefined {
  const meta = payload["meta"];
  const pagination = isRecord(meta) ? meta["pagination"] : undefined;
  const next = isRecord(pagination) ? pagination["next_page"] : undefined;
  return typeof next === "number" ? next : undefined;
}
