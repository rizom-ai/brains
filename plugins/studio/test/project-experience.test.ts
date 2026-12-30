import { expect, it } from "bun:test";
import { contributors, exampleOf, passageOf } from "../src/project-experience";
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
it("names what makes a record an example, and distinguishes outcomes from proposals", () => {
  const opportunity = (
    status: string,
  ): { entityType: string; metadata: Record<string, unknown> } => ({
    entityType: "opportunity",
    metadata: { status },
  });
  expect(exampleOf("experience", opportunity("lost"), people)).toBe(
    "Opportunity · lost",
  );
  expect(exampleOf("experience", opportunity("drafting"), people)).toBeNull();
  expect(
    exampleOf(
      "experience",
      {
        entityType: "decision",
        metadata: { status: "active", supersededBy: "x" },
      },
      people,
    ),
  ).toBeNull();
  expect(
    exampleOf(
      "contributors",
      { entityType: "action-item", metadata: { status: "done", assignedTo } },
      people,
    ),
  ).toBe("Completed task · Maria");
});
it("quotes the part that names the subject, never the header, else the beginning", () => {
  const row = {
    title: "Listening",
    content: `---\nproject: river\n---\nWe began in March. ${"x ".repeat(200)}A recording on the river.`,
  };
  expect(passageOf(row, "River recording")).toContain("on the river");
  expect(passageOf(row, "geluid")).toStartWith("We began in March.");
  expect(passageOf({ ...row, content: "" }, "geluid")).toBe("Listening");
});
