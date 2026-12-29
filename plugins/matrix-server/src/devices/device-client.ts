import type { z } from "@brains/utils/zod";
import {
  deviceCalls,
  failureSchema,
  roomUpdateSchema,
  type DeviceCall,
  type OpenDevice,
  type OpenedStatus,
  type FindMessage,
  type ReadRoom,
  type RoomMessage,
  type RoomPage,
  type RoomUpdate,
  type RunningDeviceStatus,
  type SendMessage,
  type WatchRoom,
} from "./protocol";

/**
 * People's Matrix devices, as the brain reaches them. They run in a process
 * of their own; while that one is away each call fails, within its limit.
 */
export interface DeviceProcess {
  status(): Promise<RunningDeviceStatus[]>;
  open(input: OpenDevice): Promise<OpenedStatus>;
  close(matrixUserId: string): Promise<void>;
  remove(matrixUserId: string): Promise<void>;
  approve(input: {
    matrixUserId: string;
    id: string;
    matches: boolean;
  }): Promise<boolean>;
  /**
   * Send as the person. After a failure the message may have been sent all
   * the same; sent again with the same transaction id, it arrives once.
   */
  send(input: SendMessage): Promise<string>;
  read(input: ReadRoom): Promise<RoomPage>;
  find(input: FindMessage): Promise<RoomMessage>;
  /**
   * Follow a room. Ends when the device stops: then watch again, and read
   * the page again for what came in between.
   */
  watch(input: WatchRoom, signal: AbortSignal): AsyncIterable<RoomUpdate>;
}

export function connectDevices(socketPath: string): DeviceProcess {
  const post = (
    name: string,
    input: unknown,
    signal: AbortSignal,
  ): Promise<Response> =>
    fetch(`http://devices/${name}`, {
      unix: socketPath,
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
      signal,
    });
  const call = async <Input, Output>(
    name: string,
    { output, limitMs }: DeviceCall<Input, Output>,
    input: Input,
  ): Promise<Output> => {
    const response = await post(name, input, AbortSignal.timeout(limitMs));
    if (!response.ok) throw await failure(name, response);
    return output.parse(await response.json());
  };
  return {
    status: async (): Promise<RunningDeviceStatus[]> =>
      (await call("status", deviceCalls.status, {})).devices,
    open: async (input): Promise<OpenedStatus> =>
      (await call("open", deviceCalls.open, input)).status,
    close: async (matrixUserId): Promise<void> => {
      await call("close", deviceCalls.close, { matrixUserId });
    },
    remove: async (matrixUserId): Promise<void> => {
      await call("remove", deviceCalls.remove, { matrixUserId });
    },
    approve: async (input): Promise<boolean> =>
      (await call("approve", deviceCalls.approve, input)).answered,
    send: async (input): Promise<string> =>
      (await call("send", deviceCalls.send, input)).eventId,
    read: (input): Promise<RoomPage> => call("read", deviceCalls.read, input),
    find: (input): Promise<RoomMessage> =>
      call("find", deviceCalls.find, input),
    watch: async function* (input, signal): AsyncIterable<RoomUpdate> {
      const response = await post("watch", input, signal);
      if (!response.ok || !response.body) {
        throw await failure("watch", response);
      }
      yield* linesOf(response.body, roomUpdateSchema);
    },
  };
}

async function failure(name: string, response: Response): Promise<Error> {
  const { data } = failureSchema.safeParse(
    await response.json().catch(() => undefined),
  );
  return new Error(
    `The Matrix devices did not ${name}: ${data?.error ?? response.status}`,
  );
}

async function* linesOf<T>(
  body: ReadableStream<Uint8Array>,
  schema: z.ZodType<T>,
): AsyncIterable<T> {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const chunk of body) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) yield schema.parse(JSON.parse(line));
  }
}
