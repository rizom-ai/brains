import { z } from "@brains/utils/zod";

/**
 * What the brain asks of the process that runs people's Matrix devices.
 * Each call is a POST of JSON to its name on the process's private socket,
 * and has a time limit.
 */

const matrixUserId = z.string().min(1);
const person = z.object({ matrixUserId });
const content = z.record(z.string(), z.unknown());

export interface OpenDevice {
  homeserverUrl: string;
  matrixUserId: string;
  deviceId: string;
  accessToken: string;
  recoveryKey: string;
  /** 32 bytes, base64. */
  storeKey: string;
}
const openDevice: z.ZodType<OpenDevice> = z.object({
  homeserverUrl: z.url(),
  matrixUserId,
  deviceId: z.string().min(1),
  accessToken: z.string().min(1),
  recoveryKey: z.string().min(1),
  storeKey: z.base64(),
});

/**
 * - `running`: the device runs, and holds the person's keys.
 * - `busy`: another process has its store, as during a deploy.
 * - `elsewhere`: another app holds the account's keys.
 * - `unusable`, `signed-out`: the person needs a new device.
 * - `held-back`: the crypto library failed on their data, which ends the
 *   process for everyone. They wait, and get a new device the second time.
 */
export type OpenedStatus =
  "running" | "busy" | "elsewhere" | "unusable" | "signed-out" | "held-back";
const openedStatus: z.ZodType<OpenedStatus> = z.enum([
  "running",
  "busy",
  "elsewhere",
  "unusable",
  "signed-out",
  "held-back",
]);

/** A new device of the person's, waiting for them to compare emoji. */
export interface PendingApproval {
  id: string;
  deviceId: string;
  emoji: { symbol: string; name: string }[];
}

export interface RunningDeviceStatus {
  matrixUserId: string;
  deviceId: string;
  /** Whether its last round with the homeserver worked. */
  inSync: boolean;
  pending?: PendingApproval | undefined;
}
const runningDevice: z.ZodType<RunningDeviceStatus> = z.object({
  matrixUserId,
  deviceId: z.string(),
  inSync: z.boolean(),
  pending: z
    .object({
      id: z.string(),
      deviceId: z.string(),
      emoji: z.array(z.object({ symbol: z.string(), name: z.string() })),
    })
    .optional(),
});

export interface RoomMessage {
  eventId: string;
  sender: string;
  sentAt: number;
  /** The kind of event; for one that cannot be read yet, m.room.encrypted. */
  type: string;
  /** Absent for a message whose key the device does not have yet. */
  content?: Record<string, unknown> | undefined;
}
const roomMessage: z.ZodType<RoomMessage> = z.object({
  eventId: z.string(),
  sender: z.string(),
  sentAt: z.number(),
  type: z.string(),
  content: content.optional(),
});

export interface RoomPage {
  /** Newest first. */
  messages: RoomMessage[];
  /** Where the page before this one starts; absent at the room's start. */
  before?: string | undefined;
}

/** What someone watching a room is told. */
export type RoomUpdate =
  | { type: "message"; message: RoomMessage }
  /** Messages were passed over, or can be read now: read the page again. */
  | { type: "changed" };
export const roomUpdateSchema: z.ZodType<RoomUpdate> = z.discriminatedUnion(
  "type",
  [
    z.object({ type: z.literal("message"), message: roomMessage }),
    z.object({ type: z.literal("changed") }),
  ],
);

export interface SendMessage {
  matrixUserId: string;
  roomId: string;
  /** Sent again with the same id, a message arrives once. */
  transactionId: string;
  type: string;
  content: Record<string, unknown>;
}

export interface ReadRoom {
  matrixUserId: string;
  roomId: string;
  limit: number;
  before?: string | undefined;
}

export interface FindMessage {
  matrixUserId: string;
  roomId: string;
  eventId: string;
}

export interface WatchRoom {
  matrixUserId: string;
  roomId: string;
}
export const watchRoomSchema: z.ZodType<WatchRoom> = z.object({
  matrixUserId,
  roomId: z.string().min(1),
});

/** One call: what goes in, what comes out, and the longest it may take. */
export interface DeviceCall<Input, Output> {
  input: z.ZodType<Input>;
  output: z.ZodType<Output>;
  limitMs: number;
}

export interface DeviceCalls {
  /** Every device that runs. */
  status: DeviceCall<Record<string, never>, { devices: RunningDeviceStatus[] }>;
  open: DeviceCall<OpenDevice, { status: OpenedStatus }>;
  /** Stop a device and keep its store, as for a suspended person. */
  close: DeviceCall<{ matrixUserId: string }, { closed: true }>;
  /** Stop a device and delete its store. */
  remove: DeviceCall<{ matrixUserId: string }, { removed: true }>;
  /** Whether the emoji of a device that waits for approval match. */
  approve: DeviceCall<
    { matrixUserId: string; id: string; matches: boolean },
    { answered: boolean }
  >;
  send: DeviceCall<SendMessage, { eventId: string }>;
  read: DeviceCall<ReadRoom, RoomPage>;
  /** One message of a room. */
  find: DeviceCall<FindMessage, RoomMessage>;
}
export type DeviceCallName = keyof DeviceCalls;

export const deviceCalls: DeviceCalls = {
  status: {
    input: z.object({}),
    output: z.object({ devices: z.array(runningDevice) }),
    limitMs: 5_000,
  },
  open: {
    input: openDevice,
    output: z.object({ status: openedStatus }),
    // A first start sets the account's keys up, over a dozen requests.
    limitMs: 120_000,
  },
  close: {
    input: person,
    output: z.object({ closed: z.literal(true) }),
    limitMs: 30_000,
  },
  remove: {
    input: person,
    output: z.object({ removed: z.literal(true) }),
    limitMs: 30_000,
  },
  approve: {
    input: z.object({
      matrixUserId,
      id: z.string().min(1),
      matches: z.boolean(),
    }),
    output: z.object({ answered: z.boolean() }),
    limitMs: 15_000,
  },
  send: {
    input: z.object({
      matrixUserId,
      roomId: z.string().min(1),
      transactionId: z.string().min(1),
      type: z.string().min(1),
      content,
    }),
    output: z.object({ eventId: z.string() }),
    limitMs: 30_000,
  },
  read: {
    input: z.object({
      matrixUserId,
      roomId: z.string().min(1),
      limit: z.number().int().min(1).max(100),
      before: z.string().optional(),
    }),
    output: z.object({
      messages: z.array(roomMessage),
      before: z.string().optional(),
    }),
    limitMs: 30_000,
  },
  find: {
    input: z.object({
      matrixUserId,
      roomId: z.string().min(1),
      eventId: z.string().min(1),
    }),
    output: roomMessage,
    limitMs: 30_000,
  },
};

/** How a call that did not work out is answered. */
export const failureSchema: z.ZodObject<{ error: z.ZodString }> = z.object({
  error: z.string(),
});
