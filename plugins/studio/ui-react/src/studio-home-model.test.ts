import { describe, expect, it } from "bun:test";
import {
  homeDate,
  homeSentence,
  noteAudiences,
  noteFromText,
} from "./studio-home-model";

// Home opens on one sentence that says how much needs the person, so a
// calm day reads as calm.
describe("Home's sentence", () => {
  it("reads as calm when nothing needs the person", () => {
    expect(homeSentence({ needs: 0, drafts: 0 })).toBe("Nothing needs you.");
    expect(homeSentence({ needs: 0, drafts: 1 })).toBe(
      "Nothing needs you, and one draft is waiting.",
    );
  });

  it("counts what needs the person in words", () => {
    expect(homeSentence({ needs: 1, drafts: 0 })).toBe("One thing needs you.");
    expect(homeSentence({ needs: 3, drafts: 2 })).toBe(
      "Three things need you, and two drafts are waiting.",
    );
    expect(homeSentence({ needs: 14, drafts: 0 })).toBe("14 things need you.");
  });
});

describe("Home's date", () => {
  it("names the day the page was composed", () => {
    expect(homeDate("2026-11-26T17:03:00.000Z", "en-GB", "UTC")).toBe(
      "Thursday 26 November",
    );
  });
});

describe("a note captured on Home", () => {
  it("names the public default and offers only audiences the author can write", () => {
    expect(noteAudiences("public")).toEqual([
      { value: "public", label: "Public · Everyone" },
    ]);
    expect(noteAudiences("trusted").map((a) => a.value)).toEqual([
      "public",
      "shared",
    ]);
    // Someone who may not publish a note is not offered Public.
    expect(noteAudiences("trusted", true).map((a) => a.value)).toEqual([
      "shared",
    ]);
    expect(noteAudiences("admin").map((a) => a.value)).toEqual([
      "public",
      "shared",
      "restricted",
    ]);
  });
  it("takes its first line as the heading and the rest as its body", () => {
    expect(
      noteFromText("Walkthrough capture\nA note saved from Home."),
    ).toEqual({
      slug: "walkthrough-capture",
      title: "Walkthrough capture",
      body: "# Walkthrough capture\n\nA note saved from Home.",
    });
    expect(noteFromText("  Just a title  ")).toEqual({
      slug: "just-a-title",
      title: "Just a title",
      body: "# Just a title",
    });
  });

  it("keeps a long first paragraph intact instead of saving the link label", () => {
    const paragraph =
      "We chose Juniper for the Cedar handover because Saturday is our busiest day and they offer Saturday support. Reconsider if Birch starts answering calls on Saturdays.";
    for (const body of [
      paragraph,
      `${paragraph}\n\nNext steps\n  - Call Birch.`,
    ]) {
      const note = noteFromText(body);
      expect(note?.body).toBe(body);
      expect(note?.title.length).toBeLessThanOrEqual(120);
      expect(note?.slug).toBe(
        "we-chose-juniper-for-the-cedar-handover-because-saturday-is-our-busiest-day-and",
      );
    }
  });

  it("counts whole characters at the heading boundary", () => {
    const heading = `${"a".repeat(119)}🌱`;
    expect(noteFromText(heading)?.body).toBe(`# ${heading}`);
    const text = `${heading}b`;
    expect(noteFromText(text)?.body).toBe(text);
    expect(noteFromText(text)?.title).toBe(`${"a".repeat(119)}…`);
    expect(noteFromText(text)?.slug).toBe("a".repeat(80));
  });

  it("names a note in any script within what a file name holds", () => {
    const sentence =
      "วันนี้เราได้พูดคุยกับเพื่อนบ้านเรื่องท่าเรือและสิ่งที่พวกเขาอยากเห็นในปีหน้า";
    const note = noteFromText(`${sentence}\nรายละเอียดเพิ่มเติม`);
    expect(note?.title).toBe(sentence);
    expect(
      new TextEncoder().encode(note?.slug ?? "").length,
    ).toBeLessThanOrEqual(200);
  });

  it("refuses text with nothing to name it by", () => {
    expect(noteFromText("   ")).toBeNull();
    expect(noteFromText("!!!")).toBeNull();
  });
});
