import { z } from "@brains/utils/zod";
import { isTimeZone } from "./zone";

type CalendarConfigSchema = z.ZodObject<{
  timezone: z.ZodDefault<z.ZodString>;
  refreshMinutes: z.ZodDefault<z.ZodNumber>;
}>;

export const calendarConfigSchema: CalendarConfigSchema = z.object({
  timezone: z
    .string()
    .refine(isTimeZone, {
      message: "An IANA time zone, such as Europe/Amsterdam",
    })
    .default("UTC")
    .describe(
      "The time zone the calendar is read in: where a day begins, and the clock times it shows",
    ),
  refreshMinutes: z
    .number()
    .int()
    .min(5)
    .max(1_440)
    .default(30)
    .describe("Minutes between reads of the calendars the brain subscribes to"),
});

export type CalendarConfig = z.output<typeof calendarConfigSchema>;
export type CalendarConfigInput = z.input<typeof calendarConfigSchema>;
