/** @jsxImportSource react */
import { test, expect } from "bun:test";
import { Window } from "happy-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { operatorViewStylexCSS } from "@brains/operator-view-react";
import {
  OperatorList,
  OperatorRecordRow,
  OperatorBadge,
} from "./operator-list";
import { OperatorRecordCopy, OperatorTextLink } from "./operator-record";
test("record links use the readable accent when a tap leaves hover active", async () => {
  const window = new Window({ width: 390 });
  try {
    const doc = window.document;
    // Happy DOM has no pointer. Apply the compiled hover rules to the two links.
    doc.head.innerHTML = `<style>:root{--console-accent-text:rgb(164,54,30);--console-accent-dim:rgb(193,97,76)}${operatorViewStylexCSS.replaceAll(":hover", "[data-hover]")}</style>`;
    for (const emphasis of ["title", "quiet"] as const) {
      doc.body.innerHTML = renderToStaticMarkup(
        <OperatorTextLink emphasis={emphasis} href="/entry" external={false}>
          Read
        </OperatorTextLink>,
      );
      const link = doc.querySelector("a");
      if (!link) throw new Error("Expected record link");
      link.setAttribute("data-hover", "");
      expect(window.getComputedStyle(link).color).toBe("rgb(164, 54, 30)");
    }
  } finally {
    await window.happyDOM.abort();
  }
});

for (const density of ["comfortable", "compact"] as const) {
  test(`compiled ${density} records keep badges bounded and historic failures quiet`, async () => {
    const window = new Window({ width: 1440 });
    try {
      const doc = window.document;
      doc.head.innerHTML = `<style>${operatorViewStylexCSS}</style>`;
      const long = "source/".repeat(40);
      doc.body.innerHTML = renderToStaticMarkup(
        <OperatorList density={density} presentation="editorial">
          <OperatorRecordRow
            density={density}
            tone="error"
            master
            interactive
            trailing={
              <OperatorBadge density={density} tone="error">
                {long}
              </OperatorBadge>
            }
          >
            <OperatorRecordCopy
              density={density}
              presentation="editorial"
              title={
                <OperatorTextLink emphasis="title" stretch onClick={() => {}}>
                  Manual sync · failed
                </OperatorTextLink>
              }
              description={long}
              metadata={["Imported: 0", "Completed: 2026-09-05T09:15:00.000Z"]}
            />
          </OperatorRecordRow>
        </OperatorList>,
      );
      const row = doc.querySelector("li"),
        badge = doc.querySelector("[data-record-badge]"),
        title = doc.querySelector("strong"),
        trailing = doc.querySelector("[data-record-trailing]");
      if (!row || !badge || !title || !trailing)
        throw new Error("Record structure missing");
      expect(window.getComputedStyle(row).paddingTop).toBe(
        density === "comfortable" ? "22px" : "13px",
      );
      expect(window.getComputedStyle(row).boxShadow).not.toContain("inset");
      expect(badge.textContent).toBe(long);
      expect(window.getComputedStyle(badge).maxWidth).toBe("100%");
      expect(window.getComputedStyle(badge).overflowWrap).toBe("anywhere");
      expect(window.getComputedStyle(trailing).maxWidth).toBe("40%");
      expect(window.getComputedStyle(trailing).zIndex).toBe("1");
      expect(window.getComputedStyle(title).fontSize).toBe("20px");
      expect(doc.querySelector("time")?.dateTime).toBe(
        "2026-09-05T09:15:00.000Z",
      );
      expect(doc.body.querySelector("style")).toBeNull();
    } finally {
      await window.happyDOM.abort();
    }
  });
}

test("a narrow editorial row fits an independent trailing action beside its summary", async () => {
  const window = new Window({ width: 390 });
  try {
    const doc = window.document;
    doc.head.innerHTML = `<style>${operatorViewStylexCSS}</style>`;
    doc.body.innerHTML = renderToStaticMarkup(
      <OperatorRecordRow
        density="comfortable"
        narrow
        tone="warn"
        trailing={<button>Resolve</button>}
      >
        <OperatorRecordCopy
          density="comfortable"
          narrow
          presentation="editorial"
          title="Report"
          description="Needs review"
          metadata={["High"]}
        />
      </OperatorRecordRow>,
    );
    const row = doc.querySelector("li"),
      title = doc.querySelector("strong");
    if (!row || !title) throw new Error("Missing editorial row");
    expect(window.getComputedStyle(row).paddingTop).toBe("12px");
    expect(window.getComputedStyle(title).fontSize).toBe("17px");
    expect(row.getAttribute("data-tone")).toBe("warn");
    expect(
      row.querySelector("[data-record-trailing] button")?.textContent,
    ).toBe("Resolve");
  } finally {
    await window.happyDOM.abort();
  }
});

test("a selected row reads as the current choice, not as a warning", () => {
  // A tinted accent wash turns maroon on the dark climate; Studio marks the
  // current item with its card surface and an accent edge instead.
  expect(operatorViewStylexCSS).toContain(
    "box-shadow:inset 2px 0 0 var(--console-accent)",
  );
});

// On a phone a row's copy keeps a readable measure: when its trailing
// controls leave too little room, they wrap under it instead of squeezing it.
test("a narrow row keeps its copy readable and wraps its controls below", () => {
  expect(operatorViewStylexCSS).toContain("min-width:min(100%,14rem)");
});
