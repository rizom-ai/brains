import { z } from "@brains/utils/zod";
export interface RoomFocus {
  mode: "all" | "mentions" | "muted";
  keyword?: string | undefined;
  follow?: string[] | undefined;
}
export interface RoomPreference {
  roomId: string;
  expectedPerson: string;
  revision: number;
  focus: RoomFocus;
}
export const focusSchema: z.ZodType<RoomFocus> = z.strictObject({
  mode: z.enum(["all", "mentions", "muted"]),
  keyword: z.string().max(80).optional(),
  follow: z.array(z.string().min(1).max(500)).max(50).optional(),
});
export const preferenceSchema: z.ZodType<RoomPreference> = z.strictObject({
  roomId: z.string().min(1).max(500),
  expectedPerson: z.string().min(1).max(500),
  revision: z.number().int().nonnegative(),
  focus: focusSchema,
});
