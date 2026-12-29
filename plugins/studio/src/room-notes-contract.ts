import { z } from "@brains/utils/zod";

/** A note made in a room, as a link to it. */
export interface RoomNoteLink {
  id: string;
  title: string;
  href: string;
}
export const roomNoteLinksSchema: z.ZodType<
  { notes: RoomNoteLink[] },
  { notes: RoomNoteLink[] }
> = z.object({
  notes: z.array(
    z.object({ id: z.string(), title: z.string(), href: z.string() }),
  ),
});
