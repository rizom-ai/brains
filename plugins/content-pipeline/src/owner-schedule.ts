import {
  ownerRoutes,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import {
  capabilityChangeSchema,
  capabilityViewSchema,
} from "@brains/contracts/owner-capability";
import { SerialQueue } from "@brains/utils/serial-queue";
import { z } from "@brains/utils/zod";
import type { ContentScheduler } from "./scheduler";

interface ScheduleControl {
  start(): Promise<void>;
  stop(): Promise<void>;
  routes(): ReturnType<typeof ownerRoutes>;
}

// Moving this control to Capabilities must not reset a saved pause. Retain the
// original encrypted record and require the key even for the initial start.
export function ownerSchedule(
  runtime: ServiceRuntime,
  scheduler: ContentScheduler,
): ScheduleControl {
  const setting = runtime.ownerSetting(
    "connection.publishing",
    z.strictObject({ config: z.literal(true), paused: z.boolean() }),
  );
  const queue = new SerialQueue();
  let serving = false;
  return {
    start: () =>
      queue.run(async () => {
        serving = true;
        if (setting && !(await setting.read()).value?.paused)
          await scheduler.start();
      }),
    stop: () =>
      queue.run(async () => {
        serving = false;
        await scheduler.stop();
      }),
    routes: () =>
      ownerRoutes(
        runtime,
        {
          kind: "capability",
          id: "publishing",
          group: "Publishing",
          title: "Publishing schedules",
          description:
            "Run scheduled publishing, queued publication checks and automatic draft generation.",
          pause: "Queued items stay in place. Work already running may finish.",
          resume:
            "Overdue items may run immediately when you enable schedules.",
        },
        (actor, request) =>
          queue.run(async () => {
            const headers = { "Cache-Control": "no-store" };
            const refuse = (status: number): Response =>
              Response.json(
                { error: "Schedule change refused." },
                { status, headers },
              );
            let row = await setting?.read();
            if (request.method === "POST") {
              if (!setting || !row || !serving) return refuse(403);
              const change = capabilityChangeSchema.safeParse(
                await request.json().catch(() => null),
              );
              if (!change.success) return refuse(400);
              const paused = change.data.action === "pause";
              const saved = await setting.replace(change.data.revision, actor, {
                config: true,
                paused,
              });
              if (!saved) return refuse(409);
              try {
                if (paused) await scheduler.stop();
                else await scheduler.start();
              } catch {
                // A failed start must not silently enable the scheduler on the next boot.
                if (!paused)
                  await setting.replace(saved.revision, actor, {
                    config: true,
                    paused: true,
                  });
                return refuse(503);
              }
              row = saved;
            }
            return Response.json(
              capabilityViewSchema.parse({
                management: setting ? "owner" : "missing-key",
                revision: row?.revision ?? 0,
                enabled: scheduler.isRunning(),
                scope: "Manual publishing stays available.",
              }),
              { headers },
            );
          }),
      ),
  };
}
