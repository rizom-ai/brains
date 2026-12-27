import { expect, test } from "bun:test";
import { StudioNoteDrafts } from "./studio-note-drafts";

test("a fresh Team tab starts Shared; selecting another audience applies only within that tab", () => {
  const notes = new StudioNoteDrafts("shared");
  expect(notes.readHome().visibility).toBe("shared");
  notes.updateHome({ text: "Outside", visibility: "public" });
  const draft = notes.beginHomeSave();
  if (!draft) throw new Error("Missing submission");
  notes.finishHomeSave(draft, {
    kind: "saved",
    title: "Outside",
    entityId: "outside",
  });
  expect(notes.readHome().visibility).toBe("public");
  expect(new StudioNoteDrafts("shared").readHome().visibility).toBe("shared");
  expect(new StudioNoteDrafts().readHome().visibility).toBe("public");
});

test("a note handoff never overwrites or attaches itself to an unfinished card", async () => {
  const notes = new StudioNoteDrafts();
  const source = {
    id: "first",
    hash: "v1",
    title: "First",
    visibility: "shared",
  } as const;
  notes.updateNewCard("title", "Existing");
  notes.openCard(source, "Details");
  expect(notes.readNewCard()).toEqual({
    fields: { title: "Existing" },
    saving: false,
  });
  notes.discardNewCard();
  notes.openCard(source, "Details");
  expect(notes.cardRequested()).toBe(true);
  notes.cardOpened();
  expect(notes.cardRequested()).toBe(false);
  notes.updateNewCard("title", "Adjusted");
  notes.openCard({ ...source, id: "second" }, "Wrong");
  await notes.submitNewCard(async () => ({ status: "Review" }));
  expect(notes.readNewCard()).toEqual({
    fields: { title: "Adjusted", text: "Details" },
    source,
    saving: false,
  });
  await notes.submitNewCard(async () => ({}));
  expect(notes.readNewCard()).toEqual({ fields: {}, saving: false });
  expect(notes.hasDrafts()).toBe(false);
});

test("Home keeps the exact text and audience until that draft is saved", () => {
  const notes = new StudioNoteDrafts();
  notes.updateHome({ visibility: "restricted" });
  notes.updateHome({ text: "  private\nthought  " });
  const first = notes.readHome();
  expect(first).toEqual({
    visibility: "restricted",
    text: "  private\nthought  ",
  });
  expect(new StudioNoteDrafts().readHome().text).toBe("");
  expect(notes.beginHomeSave()).toBe(first);
  expect(notes.beginHomeSave()).toBeUndefined();
  notes.updateHome({ text: "Another note" });
  const receipt = {
    kind: "saved",
    title: "private",
    entityId: "private",
  } as const;
  notes.finishHomeSave(first, receipt);
  expect(notes.readHomeSave()).toEqual(receipt);
  expect(notes.readHome()).toEqual({
    visibility: "restricted",
    text: "Another note",
  });
  expect(notes.hasDrafts()).toBe(true);
  notes.beginHomeSave();
  notes.finishHomeSave(notes.readHome(), {
    ...receipt,
    title: "Another note",
    entityId: "another",
  });
  expect(notes.hasDrafts()).toBe(false);
});

test("New card keeps every field after refusal, supports discard, and clears only on success", async () => {
  const notes = new StudioNoteDrafts();
  const fields = {
    title: "Trial",
    text: "Four weeks",
    dueDate: "2027-01-15",
    assigneeId: "mira",
  };
  for (const [key, value] of Object.entries(fields))
    notes.updateNewCard(key, value);
  expect(notes.hasDrafts()).toBe(true);
  await notes.submitNewCard(async () => ({ status: "No longer a member" }));
  expect(notes.readNewCard().fields).toEqual(fields);
  const failure = await notes
    .submitNewCard(async () => {
      throw new Error("Offline");
    })
    .catch((error: unknown) => error);
  expect(failure).toEqual(new Error("Offline"));
  expect(notes.readNewCard()).toEqual({
    fields,
    saving: false,
    uncertain: true,
  });
  expect(new StudioNoteDrafts().hasDrafts()).toBe(false);
  notes.discardNewCard();
  expect(notes.hasDrafts()).toBe(false);
  notes.updateNewCard("title", "Next");
  await notes.submitNewCard(async () => ({}));
  expect(notes.readNewCard().fields).toEqual({});
  expect(notes.hasDrafts()).toBe(false);
});

test("project card drafts stay with the signed-in person, exact binding and audience after a lost receipt", async () => {
  const notes = new StudioNoteDrafts();
  const scope = JSON.stringify([
    "alex",
    "initiatives",
    "Harbor + Fair #2",
    "shared",
  ]);
  notes.updateNewCard("title", "Listen", scope);
  expect(notes.readNewCard().fields).toEqual({});
  expect(notes.hasDrafts()).toBe(true);
  for (const other of [
    ["sam", "initiatives", "Harbor + Fair #2", "shared"],
    ["alex", "projects", "Harbor + Fair #2", "shared"],
    ["alex", "initiatives", "Harbor + Fair #2", "public"],
    ["alex", "initiatives", "Other", "shared"],
  ])
    expect(notes.readNewCard(JSON.stringify(other)).fields).toEqual({});
  let calls = 0;
  await expect(
    notes.submitNewCard(async () => {
      calls++;
      throw new Error("Disconnected");
    }, scope),
  ).rejects.toThrow();
  expect(notes.readNewCard(scope)).toMatchObject({
    fields: { title: "Listen" },
    saving: false,
    uncertain: true,
  });
  expect(calls).toBe(1);
  notes.discardNewCard(scope);
  expect(notes.hasDrafts()).toBe(false);
});

test("a slow card submission protects later edits and cannot be repeated", async () => {
  const notes = new StudioNoteDrafts();
  notes.updateNewCard("title", "Trial");
  const pending = Promise.withResolvers<unknown>();
  const request = notes.submitNewCard(() => pending.promise);
  notes.discardNewCard();
  expect(notes.readNewCard().fields["title"]).toBe("Trial");
  const repeat = await notes
    .submitNewCard(async () => ({}))
    .catch((error: unknown) => error);
  expect(repeat).toEqual(new Error("This card is already being added."));
  notes.updateNewCard("title", "Next");
  pending.resolve({});
  await request;
  expect(notes.readNewCard()).toEqual({
    fields: { title: "Next" },
    saving: false,
  });
  notes.updateNewCard("title", "");
  expect(notes.hasDrafts()).toBe(false);
});

test("Board notes stay with their card, even during a slow submission", async () => {
  const notes = new StudioNoteDrafts();
  notes.updateCard("first", "one");
  expect(notes.readCards().get("second")).toBeUndefined();
  notes.updateCard("second", "two");
  const pending = Promise.withResolvers<unknown>();
  const request = notes.submitCardNote(
    "first",
    "original",
    () => pending.promise,
  );
  expect(notes.readCards().get("first")?.saving).toBe(true);
  await expect(
    notes.submitCardNote("first", "newer", async () => ({})),
  ).rejects.toThrow("already being added");
  notes.updateCard("first", "changed");
  pending.resolve({});
  await request;
  expect(notes.readCards().get("first")).toEqual({
    text: "changed",
    saving: false,
  });
  await notes.submitCardNote("first", "newer", async () => ({}));
  expect([...notes.readCards()]).toEqual([
    ["second", { text: "two", saving: false }],
  ]);
  notes.updateCard("second", "");
  expect(notes.hasDrafts()).toBe(false);
});

test("an uncertain note keeps the submitted revision across refreshes and retries", async () => {
  const notes = new StudioNoteDrafts();
  notes.updateCard("card", "Check");
  await expect(
    notes.submitCardNote("card", "one", async () => {
      throw new Error("offline");
    }),
  ).rejects.toThrow("offline");
  const attempts: string[] = [];
  for (const revision of ["two", "three"])
    await notes.submitCardNote("card", revision, async (base) => {
      attempts.push(base);
      return { status: "Check Notes" };
    });
  expect(attempts).toEqual(["one", "one"]);
  notes.updateCard("card", "A different note");
  await notes.submitCardNote("card", "three", async (base) => {
    attempts.push(base);
    return {};
  });
  expect(attempts.at(-1)).toBe("three");
  expect(notes.hasDrafts()).toBe(false);
});
