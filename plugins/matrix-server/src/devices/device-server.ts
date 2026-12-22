import { chmod, mkdir, rm } from "node:fs/promises";
import { dirname } from "node:path";
import { getErrorMessage } from "@brains/utils/error";
import type { DeviceHost } from "./device-host";
import {
  deviceCalls,
  watchRoomSchema,
  type DeviceCall,
  type RoomUpdate,
} from "./protocol";

export interface DeviceServer {
  stop(): Promise<void>;
}

/** Answer the brain's calls on a socket only the brain's user can reach. */
export async function serveDevices(
  socketPath: string,
  host: DeviceHost,
): Promise<DeviceServer> {
  await mkdir(dirname(socketPath), { recursive: true, mode: 0o700 });
  // Left by a process that was killed; the supervisor runs one at a time.
  await rm(socketPath, { force: true });
  const call = <Input, Output>(
    { input }: DeviceCall<Input, Output>,
    work: (input: Input) => Promise<Output> | Output,
  ): { POST: (request: Request) => Promise<Response> } => ({
    POST: async (request): Promise<Response> => {
      try {
        return Response.json(await work(input.parse(await request.json())));
      } catch (error) {
        // The caller logs it; what went wrong names no secret.
        return Response.json(
          { error: getErrorMessage(error) },
          { status: 500 },
        );
      }
    },
  });
  const server = Bun.serve({
    unix: socketPath,
    // The caller sets each call's limit, and a watch has none.
    idleTimeout: 0,
    routes: {
      "/status": call(deviceCalls.status, () => ({ devices: host.status() })),
      "/open": call(deviceCalls.open, async (input) => ({
        status: await host.open(input),
      })),
      "/close": call(deviceCalls.close, async ({ matrixUserId }) => {
        await host.close(matrixUserId);
        return { closed: true as const };
      }),
      "/remove": call(deviceCalls.remove, async ({ matrixUserId }) => {
        await host.remove(matrixUserId);
        return { removed: true as const };
      }),
      "/approve": call(
        deviceCalls.approve,
        async ({ matrixUserId, id, matches }) => ({
          answered: await host.use(matrixUserId, (device) =>
            device.answerApproval(id, matches),
          ),
        }),
      ),
      "/send": call(deviceCalls.send, async ({ matrixUserId, ...message }) => ({
        eventId: await host.use(matrixUserId, (device) => device.send(message)),
      })),
      "/read": call(deviceCalls.read, ({ matrixUserId, ...page }) =>
        host.use(matrixUserId, (device) => device.readRoom(page)),
      ),
      "/find": call(deviceCalls.find, ({ matrixUserId, ...message }) =>
        host.use(matrixUserId, (device) => device.findMessage(message)),
      ),
      "/watch": {
        POST: async (request): Promise<Response> =>
          watch(request, host).catch((error: unknown) =>
            Response.json({ error: getErrorMessage(error) }, { status: 500 }),
          ),
      },
    },
    fetch: () => Response.json({ error: "No such call" }, { status: 404 }),
  });
  await chmod(socketPath, 0o600);
  return {
    stop: async (): Promise<void> => {
      await server.stop(true);
      await rm(socketPath, { force: true });
    },
  };
}

/** A room's updates as lines of JSON, until either side ends it. */
async function watch(request: Request, host: DeviceHost): Promise<Response> {
  const { matrixUserId, roomId } = watchRoomSchema.parse(await request.json());
  const lines = new TextEncoder();
  let stop: (() => void) | undefined;
  const body = new ReadableStream<Uint8Array>({
    start(controller): void {
      const tell = (update: RoomUpdate): void =>
        controller.enqueue(lines.encode(`${JSON.stringify(update)}\n`));
      const watching = host.watch(matrixUserId, roomId, tell);
      stop = watching.stop;
      void watching.ended.then(() => {
        // Ended by the caller already when it went away first.
        if (stop) controller.close();
        stop = undefined;
      });
    },
    cancel(): void {
      stop?.();
      stop = undefined;
    },
  });
  return new Response(body, {
    headers: { "content-type": "application/x-ndjson" },
  });
}
