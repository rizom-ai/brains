/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import type { FetchLike } from "@brains/utils/fetch-like";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { watchRequests } from "../../test/fixtures/settled";
import { StudioApi } from "./api";
import { ReviewPreferences } from "./review-style";
import { StudioApiProvider } from "./studio-api-context";

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;
let revision: number;
let choices: string[];
let asked: string[];
/** An answer of the test's own instead of the usual one. */
let answer: (() => Promise<Response>) | undefined;
const { watch, held, settle } = watchRequests();
const fetch: FetchLike = watch(async (_input, init) => {
  if (answer) return answer();
  const { plan } = JSON.parse(String(init?.body));
  if (plan.save) {
    revision += 1;
    ({ choices } = plan.save);
  }
  return Response.json({
    revision,
    choices,
    ...(plan.correction && { suggestions: asked }),
  });
});
const buttons = (): string[] =>
  [...document.querySelectorAll("button")].map((b) => b.textContent);
async function press(name: string): Promise<void> {
  const button = [...document.querySelectorAll("button")].find((b) =>
    b.textContent.startsWith(name),
  );
  if (!button) throw new Error(`No button ${name}: ${buttons().join(", ")}`);
  await act(async () => button.click());
  await settle();
}

beforeEach(async () => {
  revision = 0;
  choices = [];
  asked = [];
  answer = undefined;
  windowInstance = new Window({ url: "http://brain.test/studio" });
  windowInstance.document.body.innerHTML =
    '<div id="root" data-studio-root data-studio-principal-id="noor"></div>';
  restoreGlobals = installDomGlobals(windowInstance);
  const container = document.getElementById("root");
  if (!container) throw new Error("No root");
  root = createRoot(container);
  await act(async () =>
    root.render(
      <StudioApiProvider api={new StudioApi({ basePath: "/studio", fetch })}>
        <ReviewPreferences
          session="private"
          correction="Keep these short, and start with what is missing."
        />
      </StudioApiProvider>,
    ),
  );
  await press("Private review preferences");
});
afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.close();
  restoreGlobals();
});

it("keeps offering the other wish of one message while the first is saved", async () => {
  asked = ["concise", "gaps-first"];
  await press("Suggest a preference");
  expect(buttons()).toEqual([
    "Remember: Keep answers short",
    "Remember: Lead with missing evidence",
  ]);
  await press("Remember: Keep answers short");
  expect(buttons()).toEqual([
    "Forget: Keep answers short",
    "Remember: Lead with missing evidence",
  ]);
  await press("Remember: Lead");
  expect(choices).toEqual(["concise", "gaps-first"]);
});

it("says when a message asks for nothing lasting, or for what is kept already", async () => {
  await press("Suggest a preference");
  expect(document.body.textContent).toContain("Nothing saved.");
  asked = ["concise"];
  await press("Suggest a preference");
  await press("Remember");
  await press("Forget");
  expect(choices).toEqual([]);
});

it("discards the choices when a save may have landed, and reads them anew", async () => {
  asked = ["concise"];
  await press("Suggest a preference");
  const answered = Promise.withResolvers<void>();
  answer = async (): Promise<Response> => {
    await held(answered.promise);
    return Response.json({ error: "lost" }, { status: 502 });
  };
  await press("Remember: Keep answers short");
  expect(document.body.textContent).toContain("Checking preferences…");
  expect(
    [...document.querySelectorAll("button")].map((b) => [
      b.textContent,
      b.disabled,
    ]),
  ).toEqual([["Remember: Keep answers short", true]]);
  await act(async () => answered.resolve());
  await settle();
  expect(document.body.textContent).toContain(
    "Could not confirm preferences. Check again before making changes.",
  );
  expect(buttons()).toEqual(["Private review preferences"]);

  answer = undefined;
  choices = ["concise"];
  await press("Private review preferences");
  expect(document.body.textContent).not.toContain("Could not confirm");
  expect(buttons()).toEqual([
    "Forget: Keep answers short",
    "Suggest a preference from this message",
  ]);
});
