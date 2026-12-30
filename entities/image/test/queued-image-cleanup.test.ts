import { afterEach, describe, expect, it, setSystemTime } from "bun:test";
import type { CreateInput } from "@brains/entity-service";
import { imageJobs, seedPost, type ImageJobs } from "./image-job-harness";

/** What the hourly cleanup makes of an image whose generation is to come. */

let jobs: ImageJobs;
afterEach(async () => {
  setSystemTime();
  await jobs.close();
});

const hour = 60 * 60 * 1000;

const requests: Array<[string, string, Omit<CreateInput, "entityType">]> = [
  ["a title", "harbor-at-dawn", { title: "Harbor at Dawn", prompt: "Boats" }],
  ["a prompt alone", "boats-in-a-harbor", { prompt: "Boats in a Harbor" }],
  [
    "an entry it is the cover of",
    "cover-my-post",
    {
      prompt: "Boats",
      targetEntityType: "post",
      targetEntityId: "my-post",
    },
  ],
];

/** Ask for an image, and have the cleanup run hours later. */
async function requested(
  input: Omit<CreateInput, "entityType">,
  meanwhile: () => Promise<void> = async () => undefined,
): Promise<unknown> {
  jobs = await imageJobs();
  await seedPost(jobs.service, {
    id: "my-post",
    title: "My Post",
    slug: "my-post",
  });
  const create = jobs.shell.getEntityRegistry().getCreateInterceptor("image");
  if (!create) throw new Error("No create route");
  const answer = await create(
    { entityType: "image", ...input },
    { interfaceType: "web-chat", actor: { kind: "user", userId: "admin" } },
  );
  await meanwhile();
  setSystemTime(Date.now() + 2 * hour);
  await jobs.service.expireGenerationStubs(async () => false);
  return answer;
}

const statusOf = async (id: string): Promise<unknown> =>
  (await jobs.stored("image", id))?.metadata["status"];

describe.each(requests)("an image asked for by %s", (_, id, input) => {
  it("waits on while its job is in the queue, which then fills it", async () => {
    expect(await requested(input)).toMatchObject({
      result: { success: true, data: { entityId: id } },
    });
    expect(await statusOf(id)).toBe("pending");

    const [queued] = await jobs.shell.getJobQueueService().getActiveJobs();
    await jobs.run("image:image-generate", JSON.parse(queued?.data ?? "{}"));
    expect(await statusOf(id)).toBe("draft");
  });

  it("is marked failed once its job is gone", async () => {
    await requested(input, async () => {
      const queue = jobs.shell.getJobQueueService();
      const [queued] = await queue.getActiveJobs();
      if (!queued) throw new Error("No job queued");
      await queue.complete(queued.id, {});
    });
    expect(await statusOf(id)).toBe("failed");
  });
});

describe("the image a generation makes", () => {
  it("is the one its job names, or else the one its title gives", async () => {
    jobs = await imageJobs();
    const input = { title: "Harbor", prompt: "Boats" };
    expect(
      await jobs.run("image:image-generate", { ...input, imageId: "harbor-2" }),
    ).toEqual({ success: true, imageId: "harbor-2" });
    expect(await statusOf("harbor-2")).toBe("draft");
    expect(await jobs.run("image:image-generate", input)).toEqual({
      success: true,
      imageId: "harbor",
    });
  });
});
