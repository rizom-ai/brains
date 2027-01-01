/** @jsxImportSource react */
import type { CommentThread } from "@brains/contracts";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import type { FetchLike } from "@brains/utils/fetch-like";
import { isRecord } from "@brains/utils/is-record";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import { StudioCommentsBeside } from "./studio-comments-beside";
import {
  useStudioComments,
  type StudioCommentsState,
} from "./use-entry-comments";
import { watchRequests } from "../../test/fixtures/settled";

const ENTRY = { entityType: "note", entityId: "lantern-night" };
const TEXT =
  "Doors open at six.\n\nThe lanterns go out at eleven, before the last ferry.\n\nVolunteers meet at the boathouse.";
const PASSAGE = {
  quote: "The lanterns go out at eleven",
  before: "Doors open at six.\n\n",
  after: ", before the last ferry.",
};
const NOOR = { by: "noor", name: "Noor Reed" };
const TOMAS = { by: "tomas", name: "Tomas Lund" };

function thread(id: string, more: Partial<CommentThread> = {}): CommentThread {
  return {
    id,
    ...ENTRY,
    passage: PASSAGE,
    created: "2026-12-24T14:02:00.000Z",
    remarks: [
      { ...TOMAS, at: "2026-12-24T14:02:00.000Z", text: "Is eleven right?" },
    ],
    ...more,
  };
}

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
/** The threads as the brain has them. */
let threads: CommentThread[];
/** What the brain proposes to this reader. */
let proposals: CommentThread[];
let available: boolean;
let admin: boolean;
let refusal: string | null;
let acted: unknown[];
let version: number;
let reads: number;
let afterSnapshot: (() => void) | undefined;
let wake: () => void;
let state: StudioCommentsState | undefined;

const { watch, held, settle } = watchRequests();

const fetch: FetchLike = watch(async (input, init) => {
  const { pathname, searchParams } = new URL(
    String(input),
    "http://brain.test",
  );
  if (pathname.endsWith("/comment-news")) {
    if (searchParams.get("seen") !== String(version))
      return Response.json({ seen: String(version) });
    return held(
      new Promise((resolve, reject) => {
        wake = (): void => resolve(Response.json({ seen: String(version) }));
        init?.signal?.addEventListener("abort", () => reject(new Error("off")));
      }),
    );
  }
  if (pathname.endsWith("/comments") && init?.method === "POST") {
    const action = JSON.parse(String(init.body));
    acted.push(action);
    if (refusal) return Response.json({ error: refusal }, { status: 409 });
    const now = {
      ...NOOR,
      at: "2026-12-24T15:00:00.000Z",
      submissionId: action.submissionId,
    };
    const proposed = proposals.find(({ id }) => id === action.threadId);
    if (proposed) {
      proposals = proposals.filter(({ id }) => id !== action.threadId);
      const { proposed: _mark, ...accepted } = proposed;
      if (action.act === "accept") threads = [...threads, accepted];
      version += 1;
      return Response.json(action.act === "accept" ? { thread: accepted } : {});
    }
    const held = threads.find(({ id }) => id === action.threadId);
    const next =
      action.act === "open"
        ? thread("new", {
            passage: action.passage,
            remarks: [{ ...now, text: action.text }],
          })
        : !held
          ? undefined
          : action.act === "answer"
            ? {
                ...held,
                remarks: [...held.remarks, { ...now, text: action.text }],
              }
            : action.act === "resolve"
              ? { ...held, resolved: now }
              : action.act === "reopen"
                ? { ...held, resolved: undefined }
                : action.act === "attach"
                  ? { ...held, passage: action.passage }
                  : undefined;
    threads = [
      ...threads.filter(({ id }) => id !== action.threadId),
      ...(next ? [next] : []),
    ];
    version += 1;
    return Response.json(next ? { thread: next } : {});
  }
  if (pathname.endsWith("/comments")) {
    reads++;
    const snapshot = Response.json({
      available,
      seen: String(version),
      threads,
      proposals,
      me: "noor",
      admin,
    });
    afterSnapshot?.();
    afterSnapshot = undefined;
    return snapshot;
  }
  return Response.json({});
});

function Harness(props: { api: StudioApi; text: string }): ReactElement {
  state = useStudioComments(props.api, ENTRY, 10);
  return state ? (
    <StudioCommentsBeside
      comments={state}
      entry={ENTRY}
      text={props.text}
      onClose={() => state?.setOpen(false)}
    />
  ) : (
    <p>No comments here</p>
  );
}

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    CSS: windowInstance.CSS,
  });
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  threads = [];
  proposals = [];
  available = true;
  admin = false;
  refusal = null;
  acted = [];
  version = 1;
  reads = 0;
  afterSnapshot = undefined;
  wake = (): void => undefined;
  state = undefined;
});
afterEach(async () => {
  await act(async () => root.unmount());
  restoreGlobals();
  await windowInstance.happyDOM.close();
});

async function show(text = TEXT): Promise<void> {
  const api = new StudioApi({ basePath: "/studio", fetch });
  await act(async () => root.render(<Harness api={api} text={text} />));
  await settle();
}
const text = (): string => document.body.textContent;
function find(name: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find(
    (one) =>
      one.getAttribute("aria-label") === name || one.textContent.includes(name),
  );
  if (!found) throw new Error(`No button ${name} in: ${text()}`);
  return found;
}
const press = async (name: string): Promise<void> => {
  await act(async () => find(name).click());
  await settle();
};
async function write(label: string, value: string): Promise<void> {
  const field = document.querySelector<HTMLTextAreaElement>(
    `textarea[aria-label="${label}"]`,
  );
  if (!field) throw new Error(`No field ${label}`);
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(
      windowInstance.HTMLTextAreaElement.prototype,
      "value",
    )?.set;
    setter?.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("comments the brain proposes", () => {
  const proposal = (): CommentThread =>
    thread("proposed", {
      proposed: { place: "Lantern night" },
      remarks: [
        {
          ...TOMAS,
          at: "2026-12-24T13:40:00.000Z",
          text: "Is eleven right? The last ferry leaves at 22:40.",
        },
        {
          ...NOOR,
          at: "2026-12-24T13:42:00.000Z",
          text: "On festival nights it leaves at 23:45.",
        },
      ],
    });

  it("stand apart from the threads, with what was said and where", async () => {
    proposals = [proposal()];
    await show();
    expect(text()).toContain("Suggested from conversations");
    expect(text()).toContain("From the conversation in Lantern night");
    expect(text()).toContain(
      "Is eleven right? The last ferry leaves at 22:40.",
    );
    expect(text()).toContain("On festival nights it leaves at 23:45.");
    expect(text()).not.toContain("No comments yet");
    // No thread yet: nothing to reply to or resolve.
    expect(document.querySelector('textarea[aria-label="Reply"]')).toBeNull();
    expect(state?.threads).toEqual([]);
  });

  it("mark their passage in the entry only while they are looked at", async () => {
    proposals = [proposal()];
    await show();
    expect(state?.marked).toEqual([]);
    await press("The lanterns go out at eleven");
    expect(state?.marked.map(({ id }) => id)).toEqual(["proposed"]);
  });

  it("become a thread when added", async () => {
    proposals = [proposal()];
    await show();
    await press("Add to comments");
    expect(acted).toEqual([{ act: "accept", threadId: "proposed" }]);
    expect(text()).not.toContain("Suggested from conversations");
    expect(state?.threads.map(({ id }) => id)).toEqual(["proposed"]);
    expect(state?.active).toBe("proposed");
    expect(
      document.querySelector('textarea[aria-label="Reply"]'),
    ).not.toBeNull();
  });

  it("are gone when dismissed", async () => {
    proposals = [proposal()];
    await show();
    await press("Dismiss");
    expect(acted).toEqual([{ act: "dismiss", threadId: "proposed" }]);
    expect(text()).toContain("No comments yet");
  });

  it("say why one could not be added", async () => {
    proposals = [proposal()];
    refusal = "There is no such proposal";
    await show();
    await press("Add to comments");
    expect(text()).toContain("There is no such proposal");
    expect(text()).toContain("Suggested from conversations");
  });
});

describe("comments beside an entry", () => {
  it("are not offered in a brain that keeps none", async () => {
    available = false;
    await show();
    expect(text()).toBe("No comments here");
  });

  it("say how to begin when there are none", async () => {
    await show();
    expect(text()).toContain("No comments yet. Select words in the entry");
  });

  it("open a thread on the words that were chosen", async () => {
    await show();
    await act(async () => state?.begin(PASSAGE));
    expect(text()).toContain("The lanterns go out at eleven");
    expect(find("Comment").disabled).toBe(true);
    await write("Comment", "  Is eleven right?  ");
    await press("Comment");
    expect(acted).toEqual([
      {
        act: "open",
        ...ENTRY,
        passage: PASSAGE,
        text: "Is eleven right?",
        submissionId: expect.any(String),
      },
    ]);
    expect(document.querySelector("[data-comment-draft]")).toBeNull();
    expect(text()).toContain("Noor Reed");
    expect(text()).toContain("Is eleven right?");
    expect(state?.active).toBe("new");
  });

  it("keep what was written when it could not be said", async () => {
    await show();
    await act(async () => state?.begin(PASSAGE));
    await write("Comment", "Is eleven right?");
    refusal = "You cannot read this entry.";
    await press("Comment");
    expect(text()).toContain("You cannot read this entry.");
    expect(
      document.querySelector<HTMLTextAreaElement>("textarea[data-comment-new]")
        ?.value,
    ).toBe("Is eleven right?");
  });

  it("are answered, resolved and opened again", async () => {
    threads = [thread("a")];
    await show();
    await write("Reply", "On festival nights it is 23:30.");
    await press("Reply");
    expect(text()).toContain("On festival nights it is 23:30.");
    await press("Resolve");
    expect(text()).toContain("Resolved (1)");
    expect(text()).toContain("Resolved by Noor Reed");
    expect(document.querySelector('textarea[aria-label="Reply"]')).toBeNull();
    await press("Reopen");
    expect(text()).not.toContain("Resolved (1)");
    expect(acted.map((one) => (isRecord(one) ? one["act"] : one))).toEqual([
      "answer",
      "resolve",
      "reopen",
    ]);
  });

  it("are removed by who opened them, or an admin, after asking once more", async () => {
    threads = [thread("a")];
    await show();
    expect(
      [...document.querySelectorAll("button")].some((one) =>
        one.textContent.includes("Remove"),
      ),
    ).toBe(false);
    admin = true;
    await act(async () => root.unmount());
    root = createRoot(document.body.appendChild(document.createElement("div")));
    await show();
    await press("Remove this thread");
    expect(acted).toEqual([]);
    await press("Remove for everyone");
    expect(acted).toEqual([{ act: "remove", threadId: "a" }]);
    expect(text()).toContain("No comments yet.");
  });

  it("keep a thread whose words are gone, to attach to other words", async () => {
    threads = [
      thread("a", {
        passage: {
          quote: "A sentence that was cut from this note entirely",
          before: "",
          after: "",
        },
      }),
    ];
    await show();
    expect(text()).toContain("These words are no longer in the entry.");
    expect(find("Attach to the selected words").disabled).toBe(true);
    await act(async () => state?.setSelected(PASSAGE));
    await press("Attach to the selected words");
    expect(acted).toEqual([{ act: "attach", threadId: "a", passage: PASSAGE }]);
    expect(text()).not.toContain("These words are no longer in the entry.");
  });

  it("carries replacement words across a closed sheet without starting a new comment", async () => {
    threads = [
      thread("a", {
        passage: {
          quote: "The missing paragraph in that note",
          before: "",
          after: "",
        },
      }),
    ];
    await show();
    await press("Select new words");
    expect(state?.open).toBe(false);
    await act(async () => state?.begin(PASSAGE));
    expect(state?.open).toBe(true);
    expect(state?.draft).toBeNull();
    expect(acted).toEqual([]);
    await press("Attach to the selected words");
    expect(acted).toEqual([{ act: "attach", threadId: "a", passage: PASSAGE }]);
    expect(state?.attaching).toBeNull();
  });

  it("reads unchanged threads just once and follows the snapshot cursor", async () => {
    await show();
    expect(reads).toBe(1);
    await act(async () => wake());
    await settle();
    expect(reads).toBe(1);
  });

  it("catches a change between the snapshot and the first wait", async () => {
    afterSnapshot = (): void => {
      threads = [thread("b")];
      version++;
    };
    await show();
    await settle();
    expect(text()).toContain("Is eleven right?");
    expect(reads).toBe(2);
  });

  it("show what somebody else said, as soon as the brain says so", async () => {
    threads = [thread("a")];
    await show();
    expect(text()).not.toContain("Yes, eleven.");
    threads = [
      thread("a", {
        remarks: [
          ...thread("a").remarks,
          { ...TOMAS, at: "2026-12-24T16:00:00.000Z", text: "Yes, eleven." },
        ],
      }),
    ];
    version += 1;
    await act(async () => wake());
    await settle();
    expect(text()).toContain("Yes, eleven.");
  });
});
