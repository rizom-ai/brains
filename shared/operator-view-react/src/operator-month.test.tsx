/** @jsxImportSource react */
import type { RuntimeStudioWorkspaceData } from "@brains/sdk/internal/service-runtime";
import { afterEach, describe, expect, it } from "bun:test";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { Window } from "happy-dom";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { OperatorViewRenderer } from "./operator-view-renderer";
import { CSS_COMPONENTS } from "./operator-view-host";

const data: RuntimeStudioWorkspaceData = {
  view: {
    blocks: [
      {
        type: "month",
        id: "grid",
        label: "March 2027",
        month: "2027-03",
        today: "2027-03-10",
        items: [
          {
            id: "standup",
            day: "2027-03-08",
            title: "Standup",
            time: "09:30",
          },
          {
            id: "kickoff",
            day: "2027-03-11",
            title: "Kickoff",
            time: "10:00",
            target: "row-kickoff",
          },
          { id: "retreat", day: "2027-03-11", title: "Retreat" },
          { id: "review", day: "2027-03-11", title: "Review", time: "15:00" },
          { id: "dinner", day: "2027-03-11", title: "Dinner", time: "19:00" },
          { id: "easter", day: "2027-04-02", title: "Next month's first" },
          {
            id: "talk",
            day: "2027-03-16",
            title: "Talk",
            link: { kind: "external", href: "https://events.example/talk" },
          },
          {
            id: "planning",
            day: "2027-03-17",
            title: "Planning",
            time: "13:00",
            link: { kind: "entity", entityType: "event", id: "planning-1" },
          },
          {
            id: "grant",
            day: "2027-03-18",
            title: "Harbor Fund",
            label: "Deadline",
            link: { kind: "entity", entityType: "opportunity", id: "harbor" },
          },
          { id: "far", day: "2027-05-20", title: "Outside the grid" },
        ],
      },
      {
        type: "list",
        id: "agenda",
        empty: "Nothing planned.",
        items: [{ id: "row-kickoff", title: "Kickoff" }],
      },
    ],
  },
};

function render(): string {
  return renderToStaticMarkup(
    <OperatorViewRenderer
      data={data}
      onAction={async () => ({})}
      onOpenEntity={() => {}}
      renderHead={false}
    />,
  );
}

/** The markup of one day's cell. */
function cell(html: string, day: string): string {
  const at = html.indexOf(`data-month-day="${day}"`);
  if (at < 0) throw new Error(`No cell for ${day}`);
  const next = html.indexOf("data-month-day=", at + 1);
  return html.slice(at, next < 0 ? undefined : next);
}

describe("month block", () => {
  it("lays the month out in whole weeks that start on Monday", () => {
    const html = render();
    expect(html).toMatch(/<section[^>]*aria-label="March 2027"/);
    const days = Array.from(
      html.matchAll(/data-month-day="(\d{4}-\d{2}-\d{2})"/g),
      (match) => match[1],
    );
    // 1 March 2027 is a Monday; the last week runs on to Sunday 4 April.
    expect(days).toHaveLength(35);
    expect(days[0]).toBe("2027-03-01");
    expect(days.at(-1)).toBe("2027-04-04");
    const heads = Array.from(
      html.matchAll(/data-month-weekday=""[^>]*>([^<]+)</g),
      (match) => match[1],
    );
    expect(heads).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  });

  it("starts with the end of the month before when the first is not a Monday", () => {
    const html = renderToStaticMarkup(
      <OperatorViewRenderer
        data={{
          view: {
            blocks: [
              {
                type: "month",
                id: "grid",
                label: "December 2026",
                month: "2026-12",
                items: [],
              },
            ],
          },
        }}
        onAction={async () => ({})}
        onOpenEntity={() => {}}
        renderHead={false}
      />,
    );
    const days = Array.from(
      html.matchAll(/data-month-day="(\d{4}-\d{2}-\d{2})"/g),
      (match) => match[1],
    );
    expect(days[0]).toBe("2026-11-30");
    expect(days.at(-1)).toBe("2027-01-03");
    expect(cell(html, "2026-11-30")).toContain('data-outside=""');
    expect(cell(html, "2026-12-01")).not.toContain('data-outside=""');
  });

  it("says what a date is, and does not count it as an event", () => {
    const html = renderToStaticMarkup(
      <OperatorViewRenderer
        data={data}
        onAction={async () => ({})}
        onOpenEntity={() => {}}
        renderHead={false}
      />,
    );
    const day = cell(html, "2027-03-18");
    expect(day).toContain("18 March, Deadline: Harbor Fund");
    expect(day).toContain("data-month-date");
    expect(day).toContain('aria-label="18 March, 1 date"');
    expect(cell(html, "2027-03-17")).not.toContain("data-month-date");
    expect(cell(html, "2027-03-17")).toContain(
      'aria-label="17 March, 1 event"',
    );
  });

  it("shows the day of the event that is open, in place of today", () => {
    const picked = (chosen?: string): string[] => {
      const [block] = data.view.blocks;
      if (block?.type !== "month") throw new Error("No month");
      const html = renderToStaticMarkup(
        <OperatorViewRenderer
          data={{ view: { blocks: [{ ...block, chosen }] } }}
          onAction={async () => ({})}
          onOpenEntity={() => {}}
          renderHead={false}
        />,
      );
      return Array.from(
        html.matchAll(/data-month-day="([^"]+)"/g),
        (match) => match[1] ?? "",
      ).filter((day) => cell(html, day).includes('aria-pressed="true"'));
    };
    expect(picked()).toEqual(["2027-03-10"]);
    expect(picked("2027-03-17")).toEqual(["2027-03-17"]);
    // One that is not in this month leaves today where it was.
    expect(picked("2027-07-01")).toEqual(["2027-03-10"]);
  });

  it("puts each event on its day, with its time", () => {
    const html = render();
    expect(cell(html, "2027-03-08")).toContain("Standup");
    expect(cell(html, "2027-03-08")).toContain("09:30");
    expect(cell(html, "2027-03-09")).not.toContain("data-month-event");
    expect(cell(html, "2027-04-02")).toContain("Next month&#x27;s first");
    expect(html).not.toContain("Outside the grid");
  });

  it("makes a button only of an event that points at a row", () => {
    const day = cell(render(), "2027-03-11");
    expect(day).toMatch(/<button[^>]*aria-label="11 March, 10:00 Kickoff"/);
    expect(day).not.toMatch(/<button[^>]*aria-label="11 March, Retreat"/);
    expect(day).toMatch(/<div[^>]*title="11 March, Retreat"/);
  });

  it("makes a link of an event that opens a page elsewhere", () => {
    const day = cell(render(), "2027-03-16");
    expect(day).toMatch(
      /<a[^>]*href="https:\/\/events\.example\/talk"[^>]*target="_blank"[^>]*><span[^>]*>16 March, Talk<\/span><\/a>/,
    );
  });

  it("marks today", () => {
    const html = render();
    expect(cell(html, "2027-03-10")).toContain('aria-current="date"');
    expect(cell(html, "2027-03-11")).not.toContain('aria-current="date"');
  });

  it("shows three events of a full day and counts the rest", () => {
    const day = cell(render(), "2027-03-11");
    expect(day.match(/data-month-event/g)).toHaveLength(3);
    expect(day).toContain("Kickoff");
    expect(day).toContain("Retreat");
    expect(day).toContain("Review");
    expect(day).not.toContain("Dinner");
    expect(day).toContain("+1 more");
  });
});

/** The markup of the chosen day's events, under the grid. */
function agenda(html: string): string {
  const at = html.indexOf("data-month-agenda");
  if (at < 0) throw new Error("No list for the chosen day");
  return html.slice(at);
}

describe("month block on a narrow screen", () => {
  it("lets each day be chosen, and says how much it holds", () => {
    const html = render();
    expect(cell(html, "2027-03-11")).toMatch(
      /<button[^>]*data-month-pick=""[^>]*aria-label="11 March, 4 events"/,
    );
    expect(cell(html, "2027-03-08")).toContain('aria-label="8 March, 1 event"');
    expect(cell(html, "2027-03-09")).toContain(
      'aria-label="9 March, nothing planned"',
    );
  });

  it("marks a day's events as dots, three at most", () => {
    const html = render();
    const dots = (day: string): number =>
      cell(html, day).split("data-month-dot=").length - 1;
    expect(dots("2027-03-08")).toBe(1);
    expect(dots("2027-03-11")).toBe(3);
    expect(dots("2027-03-09")).toBe(0);
  });

  it("opens on today, with its events under the grid", () => {
    const html = render();
    expect(cell(html, "2027-03-10")).toMatch(
      /data-month-pick=""[^>]*aria-pressed="true"/,
    );
    expect(agenda(html)).toContain("Wednesday 10 March");
    expect(agenda(html)).toContain("Nothing planned.");
  });

  it("opens on the first day with something planned when today is in another month", () => {
    const html = renderToStaticMarkup(
      <OperatorViewRenderer
        data={{
          view: {
            blocks: [
              {
                type: "month",
                id: "grid",
                label: "March 2027",
                month: "2027-03",
                today: "2026-12-25",
                items: [
                  { id: "talk", day: "2027-03-16", title: "Talk" },
                  { id: "early", day: "2027-03-08", title: "Early" },
                ],
              },
            ],
          },
        }}
        onAction={async () => ({})}
        onOpenEntity={() => {}}
        renderHead={false}
      />,
    );
    expect(agenda(html)).toContain("Monday 8 March");
    expect(agenda(html)).toContain("Early");
  });
});

describe("month block in the browser", () => {
  let restoreGlobals: RestoreGlobals | undefined;
  let windowInstance: Window | undefined;
  let root: Root | undefined;

  afterEach(async () => {
    if (root) await act(async () => root?.unmount());
    await windowInstance?.happyDOM.abort();
    windowInstance?.close();
    restoreGlobals?.();
  });

  it("highlights the row an event points at when the event is chosen", async () => {
    windowInstance = new Window({ url: "https://brain.test/studio" });
    restoreGlobals = installDomGlobals(windowInstance, {
      Event: windowInstance.Event,
      MutationObserver: windowInstance.MutationObserver,
      getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
      matchMedia: windowInstance.matchMedia.bind(windowInstance),
    });
    const container = document.createElement("div");
    document.body.append(container);
    const created = createRoot(container);
    root = created;
    await act(async () =>
      created.render(
        <OperatorViewRenderer
          data={data}
          onAction={async () => ({})}
          onOpenEntity={() => {}}
          renderHead={false}
        />,
      ),
    );
    const event = container.querySelector<HTMLButtonElement>(
      'button[aria-label="11 March, 10:00 Kickoff"]',
    );
    if (!event) throw new Error("Expected a button for the kickoff");

    await act(async () => event.click());

    expect(
      container
        .querySelector('[data-row-id="row-kickoff"]')
        ?.hasAttribute("data-timeline-active"),
    ).toBe(true);
    expect(event.getAttribute("aria-pressed")).toBe("true");
  });

  it("opens the record of an event that links to one", async () => {
    windowInstance = new Window({ url: "https://brain.test/studio" });
    restoreGlobals = installDomGlobals(windowInstance, {
      Event: windowInstance.Event,
      MutationObserver: windowInstance.MutationObserver,
      getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
      matchMedia: windowInstance.matchMedia.bind(windowInstance),
    });
    const container = document.createElement("div");
    document.body.append(container);
    const created = createRoot(container);
    root = created;
    const opened: string[] = [];
    await act(async () =>
      created.render(
        <OperatorViewRenderer
          data={data}
          onAction={async () => ({})}
          onOpenEntity={(entityType, id) => opened.push(`${entityType}:${id}`)}
          renderHead={false}
        />,
      ),
    );
    const event = Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        '[data-month-day="2027-03-17"] button',
      ),
    ).find((button) => button.textContent === "17 March, 13:00 Planning");
    if (!event) throw new Error("Expected a button for the planning event");

    await act(async () => event.click());

    expect(opened).toEqual(["event:planning-1"]);
  });

  it("shows the whole of a full day when asked, and folds it again", async () => {
    windowInstance = new Window({ url: "https://brain.test/studio" });
    restoreGlobals = installDomGlobals(windowInstance, {
      Event: windowInstance.Event,
      MutationObserver: windowInstance.MutationObserver,
      getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
      matchMedia: windowInstance.matchMedia.bind(windowInstance),
    });
    const container = document.createElement("div");
    document.body.append(container);
    const created = createRoot(container);
    root = created;
    await act(async () =>
      created.render(
        <OperatorViewRenderer
          data={data}
          onAction={async () => ({})}
          onOpenEntity={() => {}}
          renderHead={false}
        />,
      ),
    );
    const day = container.querySelector('[data-month-day="2027-03-11"]');
    const more = (): HTMLButtonElement => {
      const button = day?.querySelector<HTMLButtonElement>("[data-month-more]");
      if (!button) throw new Error("No way to see the rest of the day");
      return button;
    };
    const shown = (): (string | null)[] =>
      Array.from(day?.querySelectorAll("[data-month-event]") ?? [], (item) =>
        item.getAttribute("data-month-event"),
      );
    expect(more().getAttribute("aria-label")).toBe("11 March, 1 more");
    expect(more().getAttribute("aria-expanded")).toBe("false");

    await act(async () => more().click());
    expect(shown()).toEqual(["kickoff", "retreat", "review", "dinner"]);
    expect(more().textContent).toBe("Show less");
    expect(more().getAttribute("aria-expanded")).toBe("true");

    await act(async () => more().click());
    expect(shown()).toEqual(["kickoff", "retreat", "review"]);
  });

  it("lists every event of the day that is chosen, and opens one from there", async () => {
    windowInstance = new Window({ url: "https://brain.test/studio" });
    restoreGlobals = installDomGlobals(windowInstance, {
      Event: windowInstance.Event,
      MutationObserver: windowInstance.MutationObserver,
      getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
      matchMedia: windowInstance.matchMedia.bind(windowInstance),
    });
    const container = document.createElement("div");
    document.body.append(container);
    const created = createRoot(container);
    root = created;
    const opened: string[] = [];
    let saved: { day: string; event?: string } | undefined;
    const render = (key: string): Promise<void> =>
      act(async () =>
        created.render(
          <OperatorViewRenderer
            key={key}
            components={{
              ...CSS_COMPONENTS,
              monthPlace: () => ({
                saved,
                save(value): void {
                  saved = value;
                },
              }),
            }}
            data={data}
            onAction={async () => ({})}
            onOpenEntity={(entityType, id) =>
              opened.push(`${entityType}:${id}`)
            }
            renderHead={false}
          />,
        ),
      );
    await render("first");
    const pick = (day: string): HTMLButtonElement => {
      const button = container.querySelector<HTMLButtonElement>(
        `[data-month-day="${day}"] button[data-month-pick]`,
      );
      if (!button) throw new Error(`No way to choose ${day}`);
      return button;
    };
    const listed = (): string[] =>
      Array.from(
        container.querySelectorAll("[data-month-agenda] [data-month-event]"),
        (item) => item.getAttribute("data-month-event") ?? "",
      );

    await act(async () => pick("2027-03-11").click());

    expect(pick("2027-03-11").getAttribute("aria-pressed")).toBe("true");
    expect(pick("2027-03-10").getAttribute("aria-pressed")).toBe("false");
    expect(container.querySelector("[data-month-agenda] h3")?.textContent).toBe(
      "Thursday 11 March",
    );
    // All four, the one the cell leaves out too.
    expect(listed()).toEqual(["kickoff", "retreat", "review", "dinner"]);

    await act(async () => pick("2027-03-17").click());
    const planning = Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        "[data-month-agenda] button",
      ),
    ).find((button) => button.textContent === "17 March, 13:00 Planning");
    if (!planning) throw new Error("Expected the planning event in the list");
    await act(async () => planning.click());

    expect(opened).toEqual(["event:planning-1"]);
    expect(saved).toEqual({ day: "2027-03-17", event: "planning" });
    await render("return");
    expect(pick("2027-03-17").getAttribute("aria-pressed")).toBe("true");
    saved = { day: "2027-05-01" };
    await render("different month");
    expect(pick("2027-03-10").getAttribute("aria-pressed")).toBe("true");
  });
});
