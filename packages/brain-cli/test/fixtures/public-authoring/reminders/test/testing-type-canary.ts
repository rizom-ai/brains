import { use } from "@rizom/brain";
import {
  analytics,
  capacityDetail,
  defineAction,
  defineRead,
  defineTool,
  z,
} from "@rizom/brain/services";
import { dueWork } from "../src/due-work";
import {
  startTestBrain,
  type TestActionResult,
  type TestBrain,
  type TestBrainOptions,
  type TestOperation,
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

  const context = { config: {}, state: {}, accountSettings: undefined };
  const operation = {
    name: "due",
    description: "Count work due.",
    permission: "trusted",
    input: dueWork.input,
    output: dueWork.output,
  } satisfies Parameters<typeof defineRead>[0];
  const change = defineAction(operation);
  const query = defineRead(operation);
  const inventory: readonly TestOperation[] = brain.operations("trusted");
  void inventory;
  const input = { by: "2030-03-02" };
  const read = await brain.read(query, input);
  if (read.success) {
    const count: number = read.data.count;
    void count;
    // @ts-expect-error A read only returns its declared output fields.
    void read.data.title;
  }
  const proposal: TestActionResult<{ count: number }> = await brain.action(
    change,
    [input, input],
  );
  void proposal;
  const result = await brain.action(change, input);
  const completed =
    "needsConfirmation" in result ? await result.approve() : result;
  if (completed.success) {
    const item = completed.data.results[0];
    if (item?.status === "done") {
      const count: number = item.output.count;
      void count;
      // @ts-expect-error Both single and approved actions keep their output schema.
      void item.output.title;
    }
  }
  // @ts-expect-error An action cannot be invoked as a read.
  await brain.read(change, input);
  // @ts-expect-error A read is not an action.
  await brain.action(query, input);
  // @ts-expect-error A read takes the declared date string.
  await brain.read(query, { by: 123 });
  // @ts-expect-error Check every item in a batch.
  await brain.action(change, [input, { by: 123 }]);
  const write = change.bind(context, () => ({ count: 1 }));
  // @ts-expect-error A read capability cannot accept an action, even with identical schemas.
  dueWork.bind("wrong-kind", write);
  // @ts-expect-error Built-in report contributions also require a read.
  analytics.report("due-work", write);
  const scalar = defineRead({ ...operation, output: z.number() }).bind(
    context,
    () => 1,
  );
  // @ts-expect-error A report must return an object, not a scalar.
  analytics.report("due-work", scalar);
  const wrongInput = defineRead({
    ...operation,
    input: z.object({ id: z.string() }),
  }).bind(context, () => ({ count: 1 }));
  // @ts-expect-error A capacity detail cannot require parameters.
  capacityDetail("reminders", wrongInput);
  // @ts-expect-error The member must take the family's date, not an id.
  dueWork.bind("wrong-input", wrongInput);
  const wrongOutput = defineRead({
    ...operation,
    output: z.object({ count: z.string() }),
  }).bind(context, () => ({ count: "one" }));
  // @ts-expect-error The member must return a numeric count.
  dueWork.bind("wrong-output", wrongOutput);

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
