import { afterEach, describe, expect, it } from "bun:test";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { imageJobs, type ImageJobs } from "../image-job-harness";

/** What of a failed image a new attempt may take the place of. */

let jobs: ImageJobs;
afterEach(() => jobs.close());

const target = (
  id: string,
): { entityType: string; id: string; visibilityScope: "restricted" } => ({
  entityType: "image",
  id,
  visibilityScope: "restricted",
});

const caller = {
  interfaceType: "web-chat",
  actor: { kind: "user", userId: "admin" },
} as const;

function route(): NonNullable<
  ReturnType<
    ReturnType<ImageJobs["shell"]["getEntityRegistry"]>["getCreateInterceptor"]
  >
> {
  const create = jobs.shell.getEntityRegistry().getCreateInterceptor("image");
  if (!create) throw new Error("No create route");
  return create;
}

describe("a failed image", () => {
  it("is still replaceable after every run of its job failed", async () => {
    jobs = await imageJobs({ canGenerateImages: false });
    await route()(
      { entityType: "image", title: "Harbor", prompt: "A harbor" },
      caller,
    );
    const generate = (): Promise<unknown> =>
      jobs.run("image:image-generate", { title: "Harbor", prompt: "A harbor" });
    await generate();
    await generate();

    expect((await jobs.stored("image", "harbor"))?.metadata["status"]).toBe(
      "failed",
    );
    expect(await jobs.service.replaceableFailure(target("harbor"))).toEqual(
      expect.any(String),
    );
  });

  it("is replaceable when its upload could not be read", async () => {
    jobs = await imageJobs();
    const store = jobs.shell.getRuntimeUploadRegistry().scoped({
      namespace: "upload",
      refKind: "upload",
      routePath: "/api/chat/uploads",
      createId: () => "upload-00000000-0000-4000-8000-000000000220",
    });
    const record = await store.save({
      filename: "robot.png",
      mediaType: "image/png",
      content: Buffer.from("not read"),
    });
    await route()(
      {
        entityType: "image",
        title: "Robot",
        from: { kind: "upload", id: record.ref.id },
      },
      caller,
    );
    await rm(join(store.getUploadDir(record.ref.id), "content"));
    await jobs.run("image:upload-promote", {
      uploadId: record.ref.id,
      imageId: "robot",
      title: "Robot",
    });

    expect((await jobs.stored("image", "robot"))?.metadata["status"]).toBe(
      "failed",
    );
    expect(await jobs.service.replaceableFailure(target("robot"))).toEqual(
      expect.any(String),
    );
  });
});
