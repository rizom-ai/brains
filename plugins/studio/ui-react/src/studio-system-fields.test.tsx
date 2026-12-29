/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { StudioSystemFields } from "./studio-system-fields";
import type { FieldDescriptor } from "./api";

const visibility: FieldDescriptor = {
  name: "visibility",
  label: "Visibility",
  widget: "select",
  options: ["shared", "restricted"],
};

for (const readOnly of [true, false]) {
  test(`omits the empty Access section for grouping vocabularies (readOnly=${readOnly})`, () => {
    const html = renderToStaticMarkup(
      <StudioSystemFields
        fields={[]}
        draft={{
          groupings: { clients: { multiple: false, values: ["Acme"] } },
        }}
        title="Access"
        readOnly={readOnly}
        onChange={() => {}}
      />,
    );
    expect(html).toBe("");
  });

  test(`omits sections when every field is conditionally hidden (readOnly=${readOnly})`, () => {
    const html = renderToStaticMarkup(
      <StudioSystemFields
        fields={[
          { ...visibility, condition: { field: "showAccess", value: true } },
        ]}
        draft={{ showAccess: false, visibility: "shared" }}
        title="Access"
        readOnly={readOnly}
        onChange={() => {}}
      />,
    );
    expect(html).toBe("");
  });
}

test("omits a read-only section with only absent optional fields", () => {
  const html = renderToStaticMarkup(
    <StudioSystemFields
      fields={[{ ...visibility, required: false }]}
      draft={{}}
      title="Access"
      readOnly
      onChange={() => {}}
    />,
  );
  expect(html).toBe("");
});

test("retains populated and required read-only fields", () => {
  const html = renderToStaticMarkup(
    <StudioSystemFields
      fields={[
        visibility,
        { name: "title", label: "Title", widget: "string", required: true },
      ]}
      draft={{ visibility: "shared" }}
      title="Access"
      readOnly
      onChange={() => {}}
    />,
  );
  expect(html).toContain("Access");
  expect(html).toContain("Visibility");
  expect(html).toContain("Shared");
  expect(html).toContain("Title");
  expect(html).toContain("Not set");
});

test("retains absent optional fields in the editable form", () => {
  const html = renderToStaticMarkup(
    <StudioSystemFields
      fields={[
        {
          name: "summary",
          label: "Summary",
          widget: "string",
          required: false,
        },
      ]}
      draft={{}}
      title="Properties"
      readOnly={false}
      onChange={() => {}}
    />,
  );
  expect(html).toContain("Properties");
  expect(html).toContain("Summary");
  expect(html).toContain("<textarea");
});

test("a select's hint is on the page it points to", () => {
  const html = renderToStaticMarkup(
    <StudioSystemFields
      fields={[{ ...visibility, description: "Who can read this entry." }]}
      draft={{ visibility: "shared" }}
      title="Access"
      readOnly={false}
      onChange={() => {}}
    />,
  );
  const described = /aria-describedby="([^"]+)"/.exec(html)?.[1];
  expect(described).toBeDefined();
  for (const id of (described ?? "").split(" ")) {
    expect(html).toContain(`id="${id}"`);
  }
  expect(html).toContain("Who can read this entry.");
});

test.each([false, true])(
  "names a group's own level for the group (readOnly=%p)",
  (readOnly) => {
    const html = renderToStaticMarkup(
      <StudioSystemFields
        fields={[
          {
            ...visibility,
            options: ["restricted", "shared"],
            optionLabels: { restricted: "Only Board" },
          },
        ]}
        draft={{ visibility: "restricted" }}
        title="Access"
        readOnly={readOnly}
        onChange={() => {}}
      />,
    );
    expect(html).toContain("Only Board");
    expect(html).not.toContain("Restricted");
  },
);
