import { expect, test } from "bun:test";
import { CommentDrafts } from "./comment-drafts";

const passage = { quote: "Tuesday", before: "On ", after: " morning" };

test("a closed panel can recover each draft, including typing during confirmation", async () => {
  const entry = new CommentDrafts();
  const draft = entry.for(passage);
  draft.write("Is this right?");
  entry.for("thread").write("Yes.");
  const receipt = Promise.withResolvers<null>();
  const sent = draft.submit(() => receipt.promise);
  expect(entry.for({ ...passage }).read()).toEqual({
    busy: true,
    text: "Is this right?",
  });
  expect(
    await draft.submit(async () => {
      throw new Error("Repeated submission");
    }),
  ).toBe(false);
  draft.write("Is this right? Please check.");
  receipt.resolve(null);
  expect(await sent).toBe(false);
  expect(draft.read().text).toBe("Is this right? Please check.");
  expect(entry.for("thread").read().text).toBe("Yes.");
  expect(new CommentDrafts().for(passage).read().text).toBe("");
  draft.discard();
  expect(entry.for(passage).read().text).toBe("");
});

test("only retrying an unconfirmed submission reuses its identity", async () => {
  const draft = new CommentDrafts().for("thread");
  const ids: string[] = [];
  const send = async (_text: string, id: string): Promise<string | null> => {
    ids.push(id);
    return ids.length === 1 ? "Not confirmed" : null;
  };
  draft.write("Yes");
  expect(await draft.submit(send)).toBe(false);
  expect(ids).toHaveLength(1);
  expect(await draft.submit(send)).toBe(true);
  expect(ids[1]).toBe(ids[0]);
  draft.write("Yes");
  expect(await draft.submit(send)).toBe(true);
  expect(ids[2]).not.toBe(ids[0]);
});
