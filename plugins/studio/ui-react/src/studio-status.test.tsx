/** @jsxImportSource react */
import { expect, it } from "bun:test";
import type { ActionState } from "@brains/app-ui-react";
import { renderToStaticMarkup } from "react-dom/server";
import { StudioActionStatus, StudioStatus } from "./studio-status";

const draw = (state: ActionState, busy?: string): string =>
  renderToStaticMarkup(
    <StudioActionStatus state={state} {...(busy !== undefined && { busy })} />,
  );

it("takes an action's tone from its state, never from its words", () => {
  const said = "Could not say.";
  expect(draw({ kind: "running", said })).toContain(
    'data-studio-status="busy" role="status"',
  );
  expect(draw({ kind: "done", said })).toContain(
    'data-studio-status="good" role="status"',
  );
  expect(draw({ kind: "failed", said })).toContain(
    'data-studio-status="error" role="alert"',
  );
});

it("says nothing when there is nothing to say", () => {
  expect(draw({ kind: "resting" }, "Saving…")).toBe("");
  expect(draw({ kind: "running" })).toBe("");
  expect(draw({ kind: "running" }, "Saving…")).toContain("Saving…");
  expect(draw({ kind: "running", said: "Checking…" }, "Saving…")).not.toContain(
    "Saving…",
  );
});

it("keeps a plain hint silent and announces what replaces a page", () => {
  expect(renderToStaticMarkup(<StudioStatus>Hint</StudioStatus>)).not.toContain(
    "role=",
  );
  expect(
    renderToStaticMarkup(<StudioStatus placement="page">Empty</StudioStatus>),
  ).toContain('role="status"');
});
