import { expect, it } from "bun:test";
import { relatedWork, contributors, termsOf } from "../src/project-experience";
const people = [
  { id: "m", name: "Maria" },
  { id: "j", name: "Jan" },
];
const assignedTo = [
  { id: "user:m", name: "Old name" },
  { name: "Jan" },
  { id: "user:former", name: "Former" },
];
it("attributes recorded work only to current members, never mentions or proposals", () => {
  expect(
    contributors("action-item", { status: "done", assignedTo }, people),
  ).toEqual(["Maria"]);
  expect(
    contributors("action-item", { status: "doing", assignedTo }, people),
  ).toEqual([]);
  expect(
    contributors(
      "assignment",
      { status: "proposed", owner: ["user:m"] },
      people,
    ),
  ).toEqual([]);
  expect(
    contributors(
      "assignment",
      { status: "completed", owner: ["user:m"] },
      people,
    ),
  ).toEqual(["Maria"]);
  const decision = {
    status: "active",
    decidedBy: [{ identity: { kind: "user", userId: "j" } }],
    mentionedBy: assignedTo,
  };
  expect(contributors("decision", decision, people)).toEqual(["Jan"]);
  expect(
    contributors("decision", { ...decision, status: "superseded" }, people),
  ).toEqual([]);
  expect(
    contributors("decision", decision, [
      ...people,
      { name: "Jan", id: "other" },
    ]),
  ).toEqual([]);
});
it("requires matching words in the work itself, not headers, and distinguishes outcomes from proposals", () => {
  const terms = termsOf("River recording grant");
  const row = {
    entityType: "opportunity",
    id: "old",
    title: "Listening",
    content: "---\nproject: river\n---\nA recording on the river.",
    metadata: { status: "lost" },
  };
  expect(relatedWork("experience", row, terms, people)).toMatchObject({
    reason: "Opportunity · lost",
    matches: ["river", "recording"],
  });
  expect(
    relatedWork(
      "experience",
      { ...row, content: "---\nproject: river\n---\nUnrelated" },
      terms,
      people,
    ),
  ).toBeNull();
  expect(
    relatedWork(
      "experience",
      { ...row, metadata: { status: "drafting" } },
      terms,
      people,
    ),
  ).toBeNull();
  expect(
    relatedWork(
      "contributors",
      {
        ...row,
        entityType: "action-item",
        metadata: { status: "done", assignedTo },
      },
      terms,
      people,
    ),
  ).toMatchObject({ reason: "Completed task · Maria" });
  expect(termsOf("the project and a grant")).toEqual([]);
});
