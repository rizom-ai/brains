import { use } from "@rizom/brain";
import { defineTool, z } from "@rizom/brain/services";
import {
  startTestBrain,
  type TestBrain,
  type TestBrainOptions,
  type TestToolResult,
} from "@rizom/brain/testing";
import reminders, { dueCount, fireReminder, reminder } from "../src/index";

const past = "2000-01-01T00:00:00.000Z";

/** What a tool answered, read through every form it takes. */
function describeAnswer(answer: TestToolResult): string {
  if ("needsConfirmation" in answer) return answer.summary;
  if (!answer.success) {
    const code: string | undefined = answer.code;
    return `${code ?? "failed"}: ${answer.error}`;
  }
  const data: unknown = answer.data;
  return JSON.stringify(data);
}

// Included by the standalone and packed typechecks, never run.
export async function testingTypeCanary(): Promise<string> {
  // The brain runs packages configured with use(), as defineBrain does.
  const options: TestBrainOptions = { plugins: [use(reminders)] };
  // @ts-expect-error A definition use() did not configure is refused.
  const unconfigured: TestBrainOptions = { plugins: [reminders] };
  void unconfigured;
  const brain: TestBrain = await startTestBrain(options);

  const added = describeAnswer(
    await brain.tool("reminders_add", { id: "a", content: "A", dueAt: past }),
  );

  const echo = defineTool({
    name: "echo",
    description: "Echo the length of a message",
    input: z.object({ message: z.string() }),
    output: z.object({ size: z.number() }),
    execute: ({ input }) => ({ size: input.message.length }),
  });
  const answer = await brain.tool(echo, { message: "Hi" });
  if ("success" in answer && answer.success) {
    const size: number = answer.data.size;
    void size;
    // @ts-expect-error A tool's output only contains its declared fields.
    void answer.data.message;
  }
  // @ts-expect-error Definition-based calls check the tool's input.
  await brain.tool(echo, { message: 1 });

  // A contract's answer is typed by the contract, and so is the request.
  const due = await brain.request(dueCount, { now: past });
  const count: number = due.status === "answered" ? due.data.count : 0;
  // @ts-expect-error A request the contract refuses does not compile.
  await brain.request(dueCount, { now: 1 });

  // A job's result is typed by its definition.
  const status = await brain.jobs.wait(fireReminder, "job-id");
  const fired: boolean | undefined = status?.result?.fired;
  // @ts-expect-error The result carries only what the job's output declares.
  void status?.result?.missing;

  // Records are typed by their definition, and only read.
  const stored = await brain.entities.get(reminder, "a");
  const done: boolean | undefined = stored?.metadata.done;
  // @ts-expect-error A test reads the brain's records; the packages write them.
  void brain.entities.create;

  const served: Response = await brain.fetch(
    new Request("https://brain.test/reminders/due"),
  );
  await brain.stop();
  return `${added} ${count} ${fired} ${done} ${served.status}`;
}
