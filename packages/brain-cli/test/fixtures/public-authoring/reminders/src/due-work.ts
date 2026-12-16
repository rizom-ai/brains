import {
  defineAgentCapability,
  defineRead,
  defineServicePlugin,
  z,
} from "@rizom/brain/services";

// A package may publish this contract alongside its own implementation.
export const dueWork = defineAgentCapability({
  name: "due-work",
  kind: "read",
  description: "Count due work in one collection by date.",
  input: z.object({ by: z.iso.date() }),
  output: z.object({ count: z.number().int().nonnegative() }),
});

const deadlines = defineRead({
  name: "due",
  description: "Deadlines on or before the selected day.",
  permission: "trusted",
  input: dueWork.input,
  output: dueWork.output,
});

export default defineServicePlugin(
  { id: "deadlines", config: z.object({}) },
  {
    operations: (context) => [
      dueWork.bind(
        "deadlines",
        deadlines.bind(context, ({ input }) => ({
          count: ["2030-01-01", "2030-03-01"].filter((date) => date <= input.by)
            .length,
        })),
      ),
    ],
  },
);
