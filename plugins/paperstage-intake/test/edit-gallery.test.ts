import { describe, expect, it } from "bun:test";
import {
  applyClaim,
  galleryActions,
  paperstageClaimTarget,
  removeExpired,
  type PaperstageClaim,
} from "../src";
import { EDITOR_SCRIPT } from "../src/editor";
import { PaperstageEditing, SAVE_PATH } from "../src/edit";
import { editRuntime } from "../src/intake-claims";
import { peer, type Harness } from "./brain";
import {
  MAKER,
  SIGNED_IN,
  type Setup,
  setup,
  make,
  claimIt,
  post,
  loaded,
  load,
  save,
  open,
} from "./editing";

describe("editing a paperstage shown in the gallery", () => {
  const entities = (s: Setup): ReturnType<Harness["getEntityService"]> =>
    s.harness.getEntityService();
  const gallery = (s: Setup): ReturnType<typeof galleryActions> =>
    galleryActions({ entityReads: entities(s), entityWrites: entities(s) });

  /** The owner's approval of a to-do as the Inbox lists it now. */
  async function approve(s: Setup, claim: PaperstageClaim): Promise<boolean> {
    const actionId = await approvalOf(s, claim);
    return actionId !== undefined && gallery(s).take(claim, actionId);
  }
  const approvalOf = async (
    s: Setup,
    claim: PaperstageClaim,
  ): Promise<string | undefined> =>
    (await gallery(s).offered([claim])).get(claim.id)?.[0]?.id;

  async function onlyClaim(s: Setup): Promise<PaperstageClaim> {
    const claims = await entities(s).listEntities({
      entityType: "paperstage-claim",
      options: { filter: { visibilityScope: "restricted" } },
    });
    const parsed = paperstageClaimTarget.schema.safeParse(claims[0]);
    if (claims.length !== 1 || !parsed.success) throw new Error("No claim");
    return parsed.data;
  }

  const stored = (
    s: Setup,
    key: string,
  ): ReturnType<ReturnType<Harness["getEntityService"]>["getEntity"]> =>
    entities(s).getEntity({
      entityType: "paperstage",
      id: `paperstage-paste-${key}`,
      visibilityScope: "restricted",
    });

  /** Made, claimed with the gallery box ticked, and approved by the owner. */
  async function shown(s: Setup): Promise<{ key: string; secret: string }> {
    const made = await make(s);
    await claimIt(s, made.key, MAKER, true);
    expect(await approve(s, await onlyClaim(s))).toBe(true);
    expect((await stored(s, made.key))?.visibility).toBe("public");
    return made;
  }

  async function edit(
    s: Setup,
    made: { key: string; secret: string },
    markdown: string,
  ): Promise<Response> {
    const { version } = loaded.parse(await (await load(s, made)).json());
    return save(s, { ...made, version, markdown });
  }

  /** Made, and shown by the owner in Studio without any claim. */
  async function shownUnclaimed(
    s: Setup,
  ): Promise<{ key: string; secret: string }> {
    const made = await make(s);
    const paperstage = await stored(s, made.key);
    if (!paperstage) throw new Error("No paperstage");
    await entities(s).updateEntity({
      entity: {
        ...paperstage,
        visibility: "public",
        metadata: {
          ...paperstage.metadata,
          slug: "a-talk",
          status: "published",
        },
      },
    });
    return made;
  }

  it("puts a to-do in the Inbox for a gallery paperstage no one claimed", async () => {
    const s = await setup();
    const made = await shownUnclaimed(s);
    const saved = await edit(s, made, "# Swapped\n\n## Something else\n");
    expect(await saved.json()).toMatchObject({ saved: 1, review: true });
    expect((await stored(s, made.key))?.visibility).toBe("restricted");

    const review = await onlyClaim(s);
    expect(review.metadata.status).toBe("new");
    expect(review.metadata.notification).toBe("none");
    expect(paperstageClaimTarget.inbox.item(review)?.summary).toBe(
      "A paperstage in the gallery was edited and needs review again.",
    );
    expect(paperstageClaimTarget.inbox.detail(review)).toContain(
      "Email: none, not claimed",
    );
    expect(paperstageClaimTarget.inbox.detail(review)).toContain(
      `/paperstage/${made.key}`,
    );
    expect(await approve(s, review)).toBe(true);
    expect((await stored(s, made.key))?.visibility).toBe("public");
    expect(paperstageClaimTarget.handled(await onlyClaim(s))).toBe(true);

    // Edited again: the same to-do opens again, not a second one.
    await edit(s, made, "# Swapped twice\n\n## Again\n");
    expect((await onlyClaim(s)).metadata.status).toBe("new");
  });

  it("does not let the review to-do keep a paperstage or list it as anyone's", async () => {
    const s = await setup();
    const made = await shownUnclaimed(s);
    await edit(s, made, "# Swapped\n\n## Something else\n");
    const review = await onlyClaim(s);
    const runtime = { entityReads: entities(s), entityWrites: entities(s) };
    expect(await applyClaim(runtime, review.id)).toBe(false);
    const html = await (await open(s, "/paperstage/mine", SIGNED_IN)).text();
    expect(html).not.toContain(`href="/paperstage/${made.key}"`);
    // Edit stays the making browser's: the to-do is no claim.
    expect(await (await open(s, `/paperstage/${made.key}`)).text()).toContain(
      "data-owner-only hidden",
    );
  });

  /** A day after the end every pasted paperstage was made with. */
  const afterItsTime = (s: Setup): number => s.now.value + 31 * 86_400_000;
  const maintained = (s: Setup): Promise<number> =>
    removeExpired(
      { entityReads: entities(s), entityWrites: entities(s) },
      new AbortController().signal,
      afterItsTime(s),
    );

  it("keeps one its owner published by hand, whose record still names an end", async () => {
    const s = await setup();
    const made = await shownUnclaimed(s);
    expect((await stored(s, made.key))?.metadata["expiresAt"]).toBeDefined();
    const page = await (await open(s, `/paperstage/${made.key}`)).text();
    expect(page).not.toContain("Kept until");

    expect(await maintained(s)).toBe(0);
    const kept = await stored(s, made.key);
    expect(kept?.visibility).toBe("public");
    // The end is gone from its record, so a draft it becomes later stays too.
    expect(kept?.metadata["expiresAt"]).toBeUndefined();
  });

  it("keeps one its owner made public by hand without publishing it", async () => {
    const s = await setup();
    const made = await make(s);
    const paperstage = await stored(s, made.key);
    if (!paperstage) throw new Error("No paperstage");
    await entities(s).updateEntity({
      entity: { ...paperstage, visibility: "public" },
    });
    expect(await maintained(s)).toBe(0);
    expect(await stored(s, made.key)).not.toBeNull();
  });

  it("opens and edits a published one after its old end, and the edit's draft stays", async () => {
    const s = await setup();
    const made = await shownUnclaimed(s);
    s.now.value = afterItsTime(s);
    expect((await load(s, made)).status).toBe(200);
    const saved = await edit(s, made, "# Swapped\n\n## Something else\n");
    expect(await saved.json()).toMatchObject({ saved: 1, review: true });
    expect((await stored(s, made.key))?.metadata["status"]).toBe("draft");
    expect(await maintained(s)).toBe(0);
    expect(await stored(s, made.key)).not.toBeNull();
  });

  it("takes it out of the gallery for review again, and the link shows the new version", async () => {
    const s = await setup();
    const made = await shown(s);
    const saved = await edit(s, made, "# Swapped\n\n## Something else\n");
    expect(saved.status).toBe(200);
    expect(await saved.clone().json()).toMatchObject({
      saved: 1,
      review: true,
    });

    // The version it answers with is the one the next save starts from.
    expect(await saved.clone().json()).toMatchObject({
      version: loaded.parse(await (await load(s, made)).json()).version,
    });

    const after = await stored(s, made.key);
    expect(after?.visibility).toBe("restricted");
    expect(after?.metadata["status"]).toBe("draft");
    expect(after?.metadata["slug"]).toBe("pasted");
    expect(after?.metadata["publishedAt"]).toBeUndefined();
    // Kept: the claim's keeping stands.
    expect(after?.metadata["expiresAt"]).toBeUndefined();
    const inGallery = await entities(s).listEntities({
      entityType: "paperstage",
      options: { filter: { visibilityScope: "public" } },
    });
    expect(inGallery).toHaveLength(0);

    const html = await (await open(s, `/paperstage/${made.key}`)).text();
    expect(html).toContain("Something else");
  });

  it("puts a to-do in the Inbox, and approving it shows the new version again", async () => {
    const s = await setup();
    const made = await shown(s);
    await edit(s, made, "# Swapped\n\n## Something else\n");

    const claim = await onlyClaim(s);
    expect(paperstageClaimTarget.handled(claim)).toBe(false);
    expect(claim.metadata.status).toBe("new");
    expect(paperstageClaimTarget.inbox.item(claim)?.summary).toBe(
      "A paperstage in the gallery was edited and needs review again.",
    );
    expect(paperstageClaimTarget.inbox.detail(claim)).toContain(
      "Gallery: edited, review again",
    );
    expect((await gallery(s).offered([claim])).get(claim.id)).toEqual([
      {
        id: expect.stringMatching(/^show-in-gallery-[a-f0-9]{32}$/),
        label: "Show in the gallery",
      },
    ]);

    expect(await approve(s, claim)).toBe(true);
    const back = await entities(s).listEntities({
      entityType: "paperstage",
      options: { filter: { visibilityScope: "public" } },
    });
    expect(back).toHaveLength(1);
    expect(back[0]?.content).toContain("Something else");
    expect(back[0]?.metadata["slug"]).toBe("swapped");
    expect(paperstageClaimTarget.handled(await onlyClaim(s))).toBe(true);
  });

  /** The same brain, stopping at the given write of a save. */
  function stoppingAt(s: Setup, write: number): PaperstageEditing {
    let writes = 0;
    const store = entities(s);
    const updateEntity: typeof store.updateEntity = async (request) => {
      writes += 1;
      if (writes === write) throw new Error("The brain stopped");
      return store.updateEntity(request);
    };
    return new PaperstageEditing(
      editRuntime({
        entityReads: store,
        entityWrites: {
          updateEntity,
          createEntity: (request) => store.createEntity(request),
          deleteEntity: (request) => store.deleteEntity(request),
        },
        classRuntimeState: s.harness.getMockShell().getRuntimeState(),
      }),
      {
        personOf: async (): Promise<undefined> => undefined,
        emailOf: async (): Promise<undefined> => undefined,
      },
      () => s.now.value,
    );
  }

  it("never leaves the gallery without a to-do, wherever the brain stops, and the next save goes on from there", async () => {
    const s = await setup();
    const made = await shown(s);
    const { version } = loaded.parse(await (await load(s, made)).json());
    const markdown = "# Swapped\n\n## Something else\n";
    const stopped = stoppingAt(s, 2).save(
      post(SAVE_PATH, { ...made, version, markdown }),
      { remoteAddress: peer },
    );
    await expect(stopped).rejects.toThrow("The brain stopped");
    // Too much rather than too little: the to-do is there, the talk still shown.
    expect(paperstageClaimTarget.handled(await onlyClaim(s))).toBe(false);
    expect((await stored(s, made.key))?.visibility).toBe("public");
    expect((await gallery(s).offered([await onlyClaim(s)])).size).toBe(0);

    const again = await save(s, { ...made, version, markdown });
    expect(await again.json()).toMatchObject({ saved: 1, review: true });
    const after = await stored(s, made.key);
    expect(after?.visibility).toBe("restricted");
    expect(after?.metadata["status"]).toBe("draft");
    expect(after?.content).toContain("Something else");
    expect(paperstageClaimTarget.handled(await onlyClaim(s))).toBe(false);
  });

  it("changes nothing when the brain stops before the to-do is there", async () => {
    const s = await setup();
    const made = await shown(s);
    const { version } = loaded.parse(await (await load(s, made)).json());
    const stopped = stoppingAt(s, 1).save(
      post(SAVE_PATH, { ...made, version, markdown: "# Swapped\n" }),
      { remoteAddress: peer },
    );
    await expect(stopped).rejects.toThrow("The brain stopped");
    expect(paperstageClaimTarget.handled(await onlyClaim(s))).toBe(true);
    expect((await stored(s, made.key))?.visibility).toBe("public");
    expect((await stored(s, made.key))?.content).not.toContain("Swapped");
  });

  it("is not saved when its to-do changed at the same moment, so it can be saved again", async () => {
    const s = await setup();
    const made = await shown(s);
    const { version } = loaded.parse(await (await load(s, made)).json());
    const store = entities(s);
    const updateEntity: typeof store.updateEntity = async (request) =>
      request.entity.entityType === "paperstage-claim"
        ? {
            entityId: request.entity.id,
            jobId: "",
            skipped: true,
            skipReason: "content-conflict",
          }
        : store.updateEntity(request);
    const editing = new PaperstageEditing(
      editRuntime({
        entityReads: store,
        entityWrites: {
          updateEntity,
          createEntity: (request) => store.createEntity(request),
          deleteEntity: (request) => store.deleteEntity(request),
        },
        classRuntimeState: s.harness.getMockShell().getRuntimeState(),
      }),
      {
        personOf: async (): Promise<undefined> => undefined,
        emailOf: async (): Promise<undefined> => undefined,
      },
      () => s.now.value,
    );
    const refused = await editing.save(
      post(SAVE_PATH, { ...made, version, markdown: "# Swapped\n" }),
      { remoteAddress: peer },
    );
    expect(refused.status).toBe(503);
    expect((await stored(s, made.key))?.visibility).toBe("public");
  });

  it("is not shown again from a to-do its owner has marked done", async () => {
    const s = await setup();
    const made = await shown(s);
    await edit(s, made, "# Swapped\n\n## Something else\n");
    const claim = await onlyClaim(s);
    const listed = (await approvalOf(s, claim)) ?? "";
    expect(listed).not.toBe("");
    await entities(s).updateEntity({
      entity: { ...claim, ...paperstageClaimTarget.inbox.withHandled(claim) },
    });
    const done = await onlyClaim(s);
    expect((await gallery(s).offered([done])).size).toBe(0);
    expect(await gallery(s).take(done, listed)).toBe(false);
    expect((await stored(s, made.key))?.visibility).toBe("restricted");
  });

  it("tells the maker it is back in the gallery once looked at again", async () => {
    const s = await setup();
    const made = await shown(s);
    await edit(s, made, "# Swapped\n\n## Something else\n");
    const html = await (
      await open(s, `/paperstage/${made.key}?review=1`)
    ).text();
    expect(html).toContain(
      "Saved. It's back in the gallery once it's been looked at again.",
    );
    // Not on a plain visit, nor once it is shown again.
    expect(
      await (await open(s, `/paperstage/${made.key}`)).text(),
    ).not.toContain("looked at again");
    await approve(s, await onlyClaim(s));
    expect(
      await (await open(s, `/paperstage/${made.key}?review=1`)).text(),
    ).not.toContain("looked at again");
    expect(EDITOR_SCRIPT).toContain("?review=1");
  });

  it("leaves the gallery alone on a save that changes nothing", async () => {
    const s = await setup();
    const made = await shown(s);
    const { markdown, version } = loaded.parse(
      await (await load(s, made)).json(),
    );
    const saved = await save(s, { ...made, version, markdown });
    expect(await saved.json()).toEqual({
      saved: 1,
      version: expect.any(String),
    });
    expect((await stored(s, made.key))?.visibility).toBe("public");
    expect(paperstageClaimTarget.handled(await onlyClaim(s))).toBe(true);
  });

  it("shows only the version its owner was offered: one edited meanwhile stays out, and its to-do says so", async () => {
    const s = await setup();
    const made = await make(s);
    await claimIt(s, made.key, MAKER, true);
    const listed = await onlyClaim(s);
    const approval = (await approvalOf(s, listed)) ?? "";
    const asked = paperstageClaimTarget.inbox.item(listed);

    s.now.value += 60_000;
    await edit(s, made, "# Swapped\n\n## Not what was looked at\n");
    // From the list as it was, and with the record as it is.
    expect(await gallery(s).take(listed, approval)).toBe(false);
    expect(await gallery(s).take(await onlyClaim(s), approval)).toBe(false);
    const waiting = await stored(s, made.key);
    expect(waiting?.visibility).toBe("restricted");
    expect(waiting?.metadata["status"]).toBe("draft");

    // Its to-do is still there, new again at the edit's time.
    const again = await onlyClaim(s);
    expect(paperstageClaimTarget.handled(again)).toBe(false);
    const item = paperstageClaimTarget.inbox.item(again);
    expect(item?.receivedAt).toBe(new Date(s.now.value).toISOString());
    expect(item?.receivedAt).not.toBe(asked?.receivedAt);
    expect(item?.summary).toBe(
      "A visitor wants to keep a paperstage they made, and asks to show it in the gallery. It was edited since they asked.",
    );
    expect(paperstageClaimTarget.inbox.detail(again)).toContain(
      "Gallery: asked, edited since",
    );

    // Looked at as it is now, it is shown as it is now.
    expect(await approve(s, again)).toBe(true);
    expect((await stored(s, made.key))?.content).toContain(
      "Not what was looked at",
    );
  });

  it("asks for another look at each edit of one that waits to come back", async () => {
    const s = await setup();
    const made = await shown(s);
    await edit(s, made, "# Swapped\n\n## Once\n");
    const approval = (await approvalOf(s, await onlyClaim(s))) ?? "";
    s.now.value += 60_000;
    await edit(s, made, "# Swapped\n\n## Twice\n");
    expect(await gallery(s).take(await onlyClaim(s), approval)).toBe(false);
    expect((await stored(s, made.key))?.visibility).toBe("restricted");
    expect(
      paperstageClaimTarget.inbox.item(await onlyClaim(s))?.receivedAt,
    ).toBe(new Date(s.now.value).toISOString());
    expect(await approve(s, await onlyClaim(s))).toBe(true);
  });

  it("saves an edit whose to-do could not be told of it, which still approves nothing unseen", async () => {
    const s = await setup();
    const made = await make(s);
    await claimIt(s, made.key, MAKER, true);
    const approval = (await approvalOf(s, await onlyClaim(s))) ?? "";
    const { version } = loaded.parse(await (await load(s, made)).json());
    const saved = await stoppingAt(s, 2).save(
      post(SAVE_PATH, { ...made, version, markdown: "# Swapped\n" }),
      { remoteAddress: peer },
    );
    expect(saved.status).toBe(200);
    expect(await gallery(s).take(await onlyClaim(s), approval)).toBe(false);
    expect((await stored(s, made.key))?.visibility).toBe("restricted");
  });

  it("changes nothing else for a paperstage not in the gallery", async () => {
    const s = await setup();
    const made = await make(s);
    await claimIt(s, made.key, MAKER, true);
    const saved = await edit(s, made, "# Waiting\n\n## Still waiting\n");
    expect(await saved.json()).toEqual({
      saved: 1,
      version: expect.any(String),
    });
    const claim = await onlyClaim(s);
    expect(paperstageClaimTarget.inbox.item(claim)?.summary).toContain(
      "asks to show it in the gallery",
    );
    expect((await stored(s, made.key))?.visibility).toBe("restricted");
  });
});
