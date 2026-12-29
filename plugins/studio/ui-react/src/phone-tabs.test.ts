import { describe, expect, it } from "bun:test";
import { phoneTabs } from "./phone-tabs";

const groups = [
  {
    area: "home" as const,
    label: "Home",
    options: [
      { value: "workspace:studio:overview", href: "/studio", label: "Home" },
      {
        value: "workspace:unified-inbox:inbox",
        href: "/studio/workspaces/unified-inbox%3Ainbox",
        label: "Inbox",
        attention: 3,
      },
    ],
  },
  {
    area: "library" as const,
    label: "Library",
    options: [
      {
        value: "type:post",
        href: "/studio/entities/post",
        label: "Posts",
        tally: 12,
      },
      { value: "type:note", href: "/studio/entities/note", label: "Notes" },
    ],
  },
  {
    area: "chat" as const,
    label: "Chat",
    options: [{ value: "workspace:chat", href: "/chat", label: "Chat" }],
  },
];

// On a phone the five sections are a tab bar, with the same lights.
describe("the phone's tabs", () => {
  it("browses lists on the first tap, without detours through their first entry", () => {
    for (const area of [
      "home",
      "library",
      "publish",
      "chat",
      "brain",
    ] as const) {
      const options = groups[1]?.options ?? [];
      const pages = { area, label: area, options };
      expect(phoneTabs([pages], "")).toMatchObject([{ opensSheet: true }]);
      expect(
        phoneTabs([{ ...pages, options: options.slice(0, 1) }], ""),
      ).toMatchObject([{ opensSheet: false }]);
    }
    expect(
      phoneTabs(groups, "workspace:studio:overview").map(
        (tab) => tab.opensSheet,
      ),
    ).toEqual([true, true, false]);
    expect(phoneTabs(groups, "type:note").map((tab) => tab.opensSheet)).toEqual(
      [true, true, false],
    );
  });

  it("keeps a main link and marks the current section", () => {
    expect(
      phoneTabs(groups, "type:note").map((tab) => ({
        area: tab.area,
        main: tab.main.value,
        active: tab.active,
        more: tab.options.length > 1,
      })),
    ).toEqual([
      {
        area: "home",
        main: "workspace:studio:overview",
        active: false,
        more: true,
      },
      { area: "library", main: "type:post", active: true, more: true },
      { area: "chat", main: "workspace:chat", active: false, more: false },
    ]);
  });

  it("light a section when anything in it needs you", () => {
    expect(
      phoneTabs(groups, "").map((tab) => [tab.area, tab.attention]),
    ).toEqual([
      ["home", 3],
      ["library", 0],
      ["chat", 0],
    ]);
  });

  it("leave out a section with nothing in it", () => {
    expect(
      phoneTabs([...groups, { area: "brain", label: "Brain", options: [] }], "")
        .length,
    ).toBe(3);
  });
});
