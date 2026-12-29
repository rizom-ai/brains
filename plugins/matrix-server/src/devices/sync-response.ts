import { z } from "@brains/utils/zod";
import { ROOM_FACT_TYPES } from "./room-encryption";
import { roomEventSchema, type RoomEvent } from "./room-reader";

/** The parts of a sync answer the device uses. */
export interface Sync {
  next_batch: string;
  to_device: { events: unknown[] };
  device_lists: { changed: string[]; left: string[] };
  device_one_time_keys_count: Record<string, number>;
  device_unused_fallback_key_types?: string[] | undefined;
  rooms: {
    join: Record<
      string,
      {
        state: { events: unknown[] };
        timeline: { events: unknown[]; limited: boolean };
      }
    >;
  };
}

const eventsSchema = z
  .object({ events: z.array(z.unknown()).default([]) })
  .default({ events: [] });
export const syncSchema: z.ZodType<Sync> = z.object({
  next_batch: z.string().min(1),
  to_device: eventsSchema,
  device_lists: z
    .object({
      changed: z.array(z.string()).default([]),
      left: z.array(z.string()).default([]),
    })
    .default({ changed: [], left: [] }),
  device_one_time_keys_count: z.record(z.string(), z.number()).default({}),
  device_unused_fallback_key_types: z.array(z.string()).optional(),
  rooms: z
    .object({
      join: z
        .record(
          z.string(),
          z.object({
            state: eventsSchema,
            timeline: z
              .object({
                events: z.array(z.unknown()).default([]),
                limited: z.boolean().default(false),
              })
              .default({ events: [], limited: false }),
          }),
        )
        .default({}),
    })
    .default({ join: {} }),
});

export const SYNC_FILTER: string = JSON.stringify({
  presence: { types: [] },
  account_data: { types: [] },
  room: {
    account_data: { types: [] },
    ephemeral: { types: [] },
    state: { types: ROOM_FACT_TYPES, lazy_load_members: true },
    timeline: { limit: 20 },
  },
});

/** The events the brain can read of those a room was sent. */
export function parsedEvents(events: readonly unknown[]): RoomEvent[] {
  return events.flatMap((event) => {
    const parsed = roomEventSchema.safeParse(event);
    return parsed.success ? [parsed.data] : [];
  });
}
