import { rm } from "node:fs/promises";
import { join } from "node:path";
import type { OpenDevice } from "../../src/devices/protocol";
import { z } from "@brains/utils/zod";
import {
  PersonDevice,
  type PersonDeviceOptions,
} from "../../src/devices/person-device";
import { installIndexedDb } from "../../src/devices/store/indexed-db";
import { WORK_MARK_SUFFIX } from "../../src/devices/store/work-mark";

/**
 * A device that lives for one errand: open, catch up, send a message, read
 * the room, close. Killed at the commit it is told to, as a crash would.
 */
export interface Errand extends OpenDevice {
  directory: string;
  /** The commit to be killed at, counting before and after each. */
  crashAt: number;
  roomId?: string | undefined;
  message?: string | undefined;
}
export const errandSchema: z.ZodType<Errand> = z.object({
  homeserverUrl: z.string(),
  matrixUserId: z.string(),
  deviceId: z.string(),
  accessToken: z.string(),
  recoveryKey: z.string(),
  storeKey: z.string(),
  directory: z.string(),
  crashAt: z.number(),
  roomId: z.string().optional(),
  message: z.string().optional(),
});

/** What the errand came to, printed as the child's last line. */
export interface Report {
  status: string;
  messages: (string | null)[];
}
export const reportSchema: z.ZodType<Report> = z.object({
  status: z.string(),
  messages: z.array(z.string().nullable()),
});

if (import.meta.main) {
  const errand = errandSchema.parse(JSON.parse(process.argv[2] ?? ""));
  let commits = 0;
  const options: PersonDeviceOptions = {
    ...errand,
    storeKey: new Uint8Array(Buffer.from(errand.storeKey, "base64")),
    factory: installIndexedDb(),
    store: {
      path: join(errand.directory, "store.sqlite"),
      onCommit: (): void => {
        commits += 1;
        if (commits === errand.crashAt) process.kill(process.pid, "SIGKILL");
      },
    },
    logger: { warn: (message, context) => console.error(message, context) },
  };
  // The kills here are not the library's doing, so nobody waits for them.
  await rm(`${options.store.path}${WORK_MARK_SUFFIX}`, { force: true });
  const opened = await PersonDevice.open(options);
  const messages: (string | null)[] = [];
  if (opened.status === "running") {
    const { device } = opened;
    const { roomId, message } = errand;
    while (!device.inSync || device.takingOldKeys) await Bun.sleep(5);
    if (roomId && message) {
      await device.send({
        roomId,
        transactionId: message,
        type: "m.room.message",
        content: { msgtype: "m.text", body: message },
      });
      const page = await device.readRoom({ roomId, limit: 100 });
      messages.push(
        ...page.messages.map(({ content }) =>
          typeof content?.["body"] === "string" ? content["body"] : null,
        ),
      );
    }
    await device.close();
  }
  console.log(JSON.stringify({ status: opened.status, messages }));
  process.exit(0);
}
