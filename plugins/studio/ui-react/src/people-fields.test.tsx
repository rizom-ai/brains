/** @jsxImportSource react */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { Window } from "happy-dom";
import { act, useState, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Field } from "./entity-fields";
import { MembersField } from "./people-fields";

let windowInstance: Window;
let restoreGlobals: RestoreGlobals;
let root: Root;
let values: unknown;

beforeEach(() => {
  windowInstance = new Window();
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    KeyboardEvent: windowInstance.KeyboardEvent,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

test("a people field shows names, not ids or JSON", async () => {
  await act(async () =>
    root.render(
      <Field
        descriptor={{
          name: "requestedBy",
          label: "Requested By",
          widget: "people",
          required: false,
        }}
        value={[{ name: "Rizom Core Team", id: "user:usr_EUrBPDVA4fFk" }]}
        onChange={() => {}}
      />,
    ),
  );

  const text = document.body.textContent;
  expect(text).toContain("Requested By");
  expect(text).toContain("Rizom Core Team");
  expect(text).not.toContain("usr_EUrBPDVA4fFk");
  expect(text).not.toContain("{");
  expect(document.querySelector("textarea")).toBeNull();
});

function Assignees(): ReactElement {
  const [value, setValue] = useState<unknown>([
    { name: "Sam Rivera", id: "user:usr_sam" },
    { name: "Mira Okafor" },
  ]);
  values = value;
  return (
    <MembersField
      label="Assigned To"
      members={[
        { id: "usr_alex", name: "Alex Morgan" },
        { id: "usr_sam", name: "Sam Rivera" },
      ]}
      value={value}
      onChange={setValue}
    />
  );
}

test("a members field adds a member by id and removes an assignee", async () => {
  await act(async () => root.render(<Assignees />));

  const text = document.body.textContent;
  expect(text).toContain("Sam Rivera");
  expect(text).toContain("Mira Okafor");
  expect(text).not.toContain("usr_sam");
  const select = document.querySelector("select");
  if (!select) throw new Error("Missing member choice");
  // Only members not yet assigned are offered.
  expect(
    Array.from(select.options).map((option) => option.textContent),
  ).toEqual(["Add a member", "Alex Morgan"]);

  await act(async () => {
    select.value = "usr_alex";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(values).toEqual([
    { name: "Sam Rivera", id: "user:usr_sam" },
    { name: "Mira Okafor" },
    { name: "Alex Morgan", id: "user:usr_alex" },
  ]);

  const remove = document.querySelector<HTMLButtonElement>(
    '[aria-label="Remove Sam Rivera"]',
  );
  if (!remove) throw new Error("Missing removal for Sam Rivera");
  await act(async () => remove.click());
  expect(values).toEqual([
    { name: "Mira Okafor" },
    { name: "Alex Morgan", id: "user:usr_alex" },
  ]);
});

test("a provenance field shows a fact read-only, and nothing when empty", async () => {
  await act(async () =>
    root.render(
      <>
        <Field
          descriptor={{ name: "origin", label: "Origin", widget: "provenance" }}
          value="board"
          onChange={() => {}}
        />
        <Field
          descriptor={{
            name: "sourceRef",
            label: "Source Ref",
            widget: "provenance",
          }}
          value={{
            sourceId: "contact-requests",
            entityType: "contact-request",
            entityId: "req-1",
          }}
          onChange={() => {}}
        />
        <Field
          descriptor={{
            name: "channelName",
            label: "Channel Name",
            widget: "provenance",
          }}
          value={undefined}
          onChange={() => {}}
        />
      </>,
    ),
  );

  const text = document.body.textContent;
  expect(text).toContain("Board");
  expect(text).toContain("contact-request · req-1");
  expect(text).not.toContain("Channel Name");
  expect(text).not.toContain("null");
  expect(document.querySelector("input, select, textarea")).toBeNull();
});

test("a people field names people stored by identity and display name", async () => {
  await act(async () =>
    root.render(
      <Field
        descriptor={{
          name: "decidedBy",
          label: "Decided By",
          widget: "people",
        }}
        value={[
          {
            identity: { kind: "user", userId: "u-sam" },
            displayName: "Sam Rivera",
          },
          { identity: { kind: "user", userId: "u-anon" } },
        ]}
        onChange={() => {}}
      />,
    ),
  );

  const text = document.body.textContent;
  expect(text).toContain("Sam Rivera");
  expect(text).toContain("Someone");
  expect(text).not.toContain("u-sam");
});

test("a provenance field reads time ranges and lists of sources", async () => {
  await act(async () =>
    root.render(
      <>
        <Field
          descriptor={{
            name: "timeRange",
            label: "Time Range",
            widget: "provenance",
          }}
          value={{
            start: "2026-10-01T10:00:00.000Z",
            end: "2026-10-01T10:05:00.000Z",
          }}
          onChange={() => {}}
        />
        <Field
          descriptor={{
            name: "sources",
            label: "Sources",
            widget: "provenance",
          }}
          value={[
            {
              id: "post-1",
              title: "Field notes",
              url: "https://example.com/notes",
            },
          ]}
          onChange={() => {}}
        />
      </>,
    ),
  );

  const text = document.body.textContent;
  expect(text).toContain("2026-10-01 10:00 UTC → 2026-10-01 10:05 UTC");
  expect(text).toContain("Field notes");
  expect(text).not.toContain("{");
});

test("a peer's card reads as facts beside the owner's editable notes", async () => {
  await act(async () =>
    root.render(
      <>
        <Field
          descriptor={{ name: "about", label: "About", widget: "provenance" }}
          value="Studies how coastal towns plan for rising water."
          onChange={() => {}}
        />
        <Field
          descriptor={{ name: "skills", label: "Skills", widget: "provenance" }}
          value={[
            {
              name: "Flood mapping",
              description: "Reads elevation data into flood maps",
              tags: ["maps", "water"],
            },
          ]}
          onChange={() => {}}
        />
        <Field
          descriptor={{
            name: "notes",
            label: "Notes",
            widget: "text",
            required: false,
          }}
          value="Met at the harbor session."
          onChange={() => {}}
        />
      </>,
    ),
  );

  const facts = [
    ...document.querySelectorAll('[data-studio-field="provenance"]'),
  ].map((fact) => fact.textContent);
  expect(facts).toHaveLength(2);
  expect(facts[0]).toContain("Studies how coastal towns plan");
  expect(facts[1]).toContain("Flood mapping");
  expect(facts[1]).toContain("Reads elevation data into flood maps");
  expect(facts[1]).toContain("maps");
  // The card's facts hold nothing to type into; the notes are the one field.
  expect(
    document.querySelector(
      '[data-studio-field="provenance"] :is(input, textarea)',
    ),
  ).toBeNull();
  const editable = [...document.querySelectorAll("input, select, textarea")];
  expect(editable).toHaveLength(1);
  expect(editable[0]?.tagName).toBe("TEXTAREA");
  expect(Reflect.get(editable[0] ?? {}, "value")).toBe(
    "Met at the harbor session.",
  );
});

test("an empty people field shows nothing rather than claiming nobody", async () => {
  await act(async () =>
    root.render(
      <Field
        descriptor={{
          name: "decidedBy",
          label: "Decided By",
          widget: "people",
        }}
        value={undefined}
        onChange={() => {}}
      />,
    ),
  );

  expect(document.body.textContent).toBe("");
});
