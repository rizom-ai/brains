import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { BaseEntity, CreateInput } from "@brains/entity-service";
import {
  VALID_PNG_ASSET_REF,
  imageJobs,
  seedPost,
  type ImageJobs,
} from "./image-job-harness";

/**
 * A generated image never takes the place of one that only has its name: a
 * photo somebody saved, one the person asking cannot see, or an image made
 * for something else. The image an entry had made for it is made anew in
 * place.
 */

// Two pixels wide, where the model's image is one.
const PHOTO = `data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAADElEQVR42mNgoBMAAABpAAFEI8ARAAAAAElFTkSuQmCC`;

const caller = {
  interfaceType: "web-chat",
  actor: { kind: "user", userId: "admin" },
} as const;

let jobs: ImageJobs;
beforeEach(async () => {
  jobs = await imageJobs();
});
afterEach(() => jobs.close());

async function savePhoto(id: string, title: string): Promise<BaseEntity> {
  await jobs.service.createEntity({
    entity: {
      id,
      entityType: "image",
      content: PHOTO,
      visibility: "restricted",
      metadata: {
        title,
        alt: "My own photo",
        status: "draft",
        format: "png",
        width: 2,
        height: 1,
      },
    },
  });
  return storedImage(id);
}

async function storedImage(id: string): Promise<BaseEntity> {
  const stored = await jobs.stored("image", id);
  if (!stored) throw new Error(`No image "${id}"`);
  return stored;
}

const imageIds = async (): Promise<string[]> =>
  (
    await jobs.service.listEntities({
      entityType: "image",
      options: { filter: { visibilityScope: "restricted" } },
    })
  )
    .map(({ id }) => id)
    .sort();

/** Ask for an image as a person does; its job waits in the queue. */
async function ask(input: Omit<CreateInput, "entityType">): Promise<string> {
  const route = jobs.shell.getEntityRegistry().getCreateInterceptor("image");
  if (!route) throw new Error("No create route");
  const answer = await route({ entityType: "image", ...input }, caller);
  if (answer.kind !== "handled" || !answer.result.success)
    throw new Error(JSON.stringify(answer));
  const { entityId, attachment } = answer.result.data;
  if (!entityId) throw new Error("No image named");
  // The picture the answer shows is the one that is being made.
  expect(attachment?.source).toMatchObject({ entityId });
  return entityId;
}

async function runQueued(): Promise<void> {
  const queue = jobs.shell.getJobQueueService();
  const [queued] = await queue.getActiveJobs();
  if (!queued) throw new Error("No job queued");
  expect(await jobs.run(queued.type, JSON.parse(queued.data))).toMatchObject({
    success: true,
  });
  await queue.complete(queued.id, {});
}

describe("a stored image with the name a generated one would take", () => {
  it("stays when somebody asks for an image of that title", async () => {
    const photo = await savePhoto("passport", "Passport");

    expect(await ask({ title: "Passport", prompt: "A passport" })).toBe(
      "passport-2",
    );
    await runQueued();

    expect(await storedImage("passport")).toEqual(photo);
    expect(await storedImage("passport-2")).toMatchObject({
      content: VALID_PNG_ASSET_REF,
      metadata: { title: "Passport", status: "draft" },
    });
  });

  it("stays when it was generated before, too", async () => {
    await ask({ title: "Harbor", prompt: "A harbor" });
    await runQueued();
    const first = await storedImage("harbor");

    expect(await ask({ title: "Harbor", prompt: "A harbor at night" })).toBe(
      "harbor-2",
    );
    await runQueued();

    expect(await storedImage("harbor")).toEqual(first);
  });

  it("stays when an entry gets a cover of that title", async () => {
    await seedPost(jobs.service, { id: "trip", title: "Trip", slug: "trip" });
    const photo = await savePhoto("cover-trip", "Cover Trip");

    expect(
      await ask({
        prompt: "A road",
        targetEntityType: "post",
        targetEntityId: "trip",
      }),
    ).toBe("cover-trip-2");
    await runQueued();

    expect(await storedImage("cover-trip")).toEqual(photo);
    expect((await jobs.stored("post", "trip"))?.metadata).toMatchObject({
      coverImageId: "cover-trip-2",
    });
  });

  it("stays when a job names its image by its title alone", async () => {
    await seedPost(jobs.service, {
      id: "launch-day",
      title: "Launch Day",
      slug: "launch-day",
    });
    const photo = await savePhoto("launch-day-image", "Launch Day Image");

    expect(
      await jobs.run("image:image-generate", {
        prompt: "Social media graphic for: Launch Day",
        title: "Launch Day Image",
        targetEntityType: "post",
        targetEntityId: "launch-day",
      }),
    ).toEqual({ success: true, imageId: "launch-day-image-2" });

    expect(await storedImage("launch-day-image")).toEqual(photo);
    expect((await jobs.stored("post", "launch-day"))?.metadata).toMatchObject({
      coverImageId: "launch-day-image-2",
    });
  });

  it("stays when a preview of an entry is rendered to an image", async () => {
    await jobs.close();
    jobs = await imageJobs({
      attachment: {
        type: "image",
        data: Buffer.from(PHOTO.slice(PHOTO.indexOf(",") + 1), "base64"),
        mimeType: "image/png",
        filename: "preview.png",
      },
    });
    await seedPost(jobs.service, { id: "trip", title: "Trip", slug: "trip" });
    const photo = await savePhoto("og-post-trip", "OG Post Trip");

    expect(
      await ask({
        from: {
          kind: "entity-attachment",
          sourceEntityType: "post",
          sourceEntityId: "trip",
          attachmentType: "og-image",
        },
      }),
    ).toBe("og-post-trip-2");
    await runQueued();

    expect(await storedImage("og-post-trip")).toEqual(photo);
  });
});

describe("an image made before", () => {
  const cover = {
    prompt: "A road",
    targetEntityType: "post",
    targetEntityId: "trip",
  };

  it("is made anew in place when the same entry asks for its cover", async () => {
    await seedPost(jobs.service, { id: "trip", title: "Trip", slug: "trip" });
    expect(await ask(cover)).toBe("cover-trip");
    await runQueued();

    expect(await ask(cover)).toBe("cover-trip");
    await runQueued();

    expect(await imageIds()).toEqual(["cover-trip"]);
  });

  it("is filled again when the run that made it is repeated", async () => {
    await ask({ title: "Harbor", prompt: "A harbor" });
    const [queued] = await jobs.shell.getJobQueueService().getActiveJobs();
    await runQueued();

    await jobs.run("image:image-generate", JSON.parse(queued?.data ?? "{}"));

    expect(await imageIds()).toEqual(["harbor"]);
  });

  it("is tried again in place when nothing came of it", async () => {
    await jobs.close();
    jobs = await imageJobs({ canGenerateImages: false });
    await ask({ title: "Harbor", prompt: "A harbor" });
    const queue = jobs.shell.getJobQueueService();
    const [queued] = await queue.getActiveJobs();
    if (!queued) throw new Error("No job queued");
    await jobs.run(queued.type, JSON.parse(queued.data));
    await queue.complete(queued.id, {});
    expect((await storedImage("harbor")).metadata["status"]).toBe("failed");

    expect(await ask({ title: "Harbor", prompt: "A harbor" })).toBe("harbor");
    expect(await imageIds()).toEqual(["harbor"]);
  });
});
