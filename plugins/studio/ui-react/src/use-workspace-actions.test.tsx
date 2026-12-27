/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { QueryClientProvider, useMutation } from "@tanstack/react-query";
import { Window } from "happy-dom";
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  caughtError,
  installDomGlobals,
  type RestoreGlobals,
} from "@brains/test-utils";
import type { StudioWorkspaceInfo } from "./api";
import type { EditorMode } from "./editor-workflow";
import type { DeclarativeWorkspaceActionInput } from "./mutations";
import { createStudioQueryClient } from "./query-client";
import {
  useWorkspaceActions,
  type WorkspaceActions,
  type WorkspaceActionsInput,
} from "./use-workspace-actions";

function publishingWorkspace(
  overrides: Partial<StudioWorkspaceInfo> = {},
): StudioWorkspaceInfo {
  return {
    id: "content-pipeline:publishing",
    pluginId: "content-pipeline",
    label: "Publishing",
    rendererName: "DeclarativeOperatorWorkspace",
    priority: 1,
    permission: "trusted",
    entityTypes: ["post"],
    lifecycle: {
      field: "status",
      initial: "draft",
      states: [
        { id: "draft", label: "Draft" },
        { id: "published", label: "Published" },
      ],
      steps: [
        {
          action: "queue",
          label: "Add to queue",
          from: ["draft"],
          to: "draft",
        },
        {
          action: "publish",
          label: "Publish now",
          from: ["draft"],
          to: "published",
          confirms: true,
        },
      ],
    },
    section: "publish",
    ...overrides,
  };
}

const refreshAction = {
  actionId: "refresh",
  label: "Refresh",
  input: {},
};

const editingPost: EditorMode = {
  kind: "edit",
  entity: {
    id: "p1",
    entityType: "post",
    frontmatter: {},
    updated: "2026-09-19T00:00:00.000Z",
    created: "2026-09-19T00:00:00.000Z",
    body: "",
    contentHash: "hash-1",
  },
};

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance);
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  await windowInstance.happyDOM.abort();
  windowInstance.close();
  restoreGlobals();
});

interface Harness {
  dispatched: DeclarativeWorkspaceActionInput[];
  opened: string[];
  actions: () => WorkspaceActions;
}

async function renderActions(
  result: unknown,
  overrides: Partial<WorkspaceActionsInput> = {},
): Promise<Harness> {
  const harness: Harness = {
    dispatched: [],
    opened: [],
    actions: (): WorkspaceActions => {
      throw new Error("hook did not render");
    },
  };
  const client = createStudioQueryClient();
  let latest: WorkspaceActions | undefined;
  function Probe(): ReactElement | null {
    const declarativeWorkspaceActionMutation = useMutation({
      mutationFn: async (
        actionInput: DeclarativeWorkspaceActionInput,
      ): Promise<unknown> => {
        harness.dispatched.push(actionInput);
        return result;
      },
    });
    latest = useWorkspaceActions({
      queryClient: client,
      workspaces: [publishingWorkspace()],
      activeWorkspaceId: null,
      entityType: "post",
      mode: editingPost,
      publishable: true,
      declarativeWorkspaceActionMutation,
      openEntity: (id): void => {
        harness.opened.push(id);
      },
      ...overrides,
    });
    return null;
  }
  await act(async () => {
    root.render(
      createElement(QueryClientProvider, { client }, createElement(Probe)),
    );
  });
  harness.actions = (): WorkspaceActions => {
    if (!latest) throw new Error("hook did not render");
    return latest;
  };
  return harness;
}

describe("useWorkspaceActions", () => {
  const publish = {
    action: "publish",
    label: "Publish now",
    confirms: true as const,
  };
  const queue = { action: "queue", label: "Add to queue" };

  it("refuses a step for an entity type no lifecycle covers", async () => {
    const harness = await renderActions({ success: true });

    let caught: unknown;
    try {
      await harness.actions().performLifecycleStep({
        entityType: "note",
        entityId: "n1",
        step: queue,
      });
    } catch (error) {
      caught = error;
    }

    expect(caughtError(caught).message).toBe(
      "No workspace moves this entry along",
    );
    expect(harness.dispatched).toEqual([]);
  });

  it("prepares a confirmation for a step that asks for one, and does not reopen yet", async () => {
    const harness = await renderActions({
      kind: "prepared-confirmation",
      token: "token-1",
      summary: "Publish this post?",
      expiresAt: "2026-09-19T01:00:00.000Z",
    });

    const outcome = await harness.actions().performLifecycleStep({
      entityType: "post",
      entityId: "p1",
      step: publish,
    });

    expect(harness.dispatched[0]?.action).toMatchObject({
      actionId: "publish",
      label: "Publish now",
      input: {
        entityType: "post",
        entityId: "p1",
        expectedContentHash: "hash-1",
      },
      invocation: { mode: "prepare" },
    });
    expect(outcome).toEqual({
      needsConfirmation: true,
      summary: "Publish this post?",
      token: "token-1",
    });
    expect(harness.opened).toEqual([]);
  });

  it("rejects a prepare response that is not a usable confirmation", async () => {
    const harness = await renderActions({ kind: "something-else" });

    let caught: unknown;
    try {
      await harness.actions().performLifecycleStep({
        entityType: "post",
        entityId: "p1",
        step: publish,
      });
    } catch (error) {
      caught = error;
    }

    expect(caughtError(caught).message).toBe("The confirmation is unavailable");
  });

  it("takes a confirmed step and reopens the entry being edited", async () => {
    const harness = await renderActions({ success: true });

    const outcome = await harness.actions().performLifecycleStep({
      entityType: "post",
      entityId: "p1",
      step: publish,
      confirmationToken: "token-1",
    });

    expect(harness.dispatched[0]?.action.input).toMatchObject({
      expectedContentHash: "hash-1",
    });
    expect(harness.dispatched[0]?.action.invocation).toEqual({
      mode: "execute",
      token: "token-1",
    });
    expect(outcome).toEqual({ success: true });
    expect(harness.opened).toEqual(["p1"]);
  });

  it("asks a step's fixed question first, then takes it once confirmed", async () => {
    const harness = await renderActions(
      { success: true },
      { publishable: false },
    );
    const drop = { action: "drop", label: "Drop", asks: "Drop this card?" };

    const asked = await harness.actions().performLifecycleStep({
      entityType: "post",
      entityId: "p1",
      step: drop,
    });
    expect(asked).toEqual({
      needsConfirmation: true,
      summary: "Drop this card?",
      token: "",
    });
    expect(harness.dispatched).toEqual([]);

    const outcome = await harness.actions().performLifecycleStep({
      entityType: "post",
      entityId: "p1",
      step: drop,
      confirmed: true,
    });
    expect(harness.dispatched[0]?.action).toEqual({
      actionId: "drop",
      label: "Drop",
      input: { entityType: "post", entityId: "p1" },
    });
    expect(outcome).toEqual({ success: true });
  });

  it("queues only the version open in the editor", async () => {
    const harness = await renderActions({ success: true });

    const outcome = await harness.actions().performLifecycleStep({
      entityType: "post",
      entityId: "p1",
      step: queue,
    });

    expect(harness.dispatched[0]?.action).toEqual({
      actionId: "queue",
      label: "Add to queue",
      input: {
        entityType: "post",
        entityId: "p1",
        expectedContentHash: "hash-1",
      },
    });
    expect(outcome).toEqual({ success: true });
    expect(harness.opened).toEqual(["p1"]);
  });

  it("surfaces a failed step and leaves the editor alone", async () => {
    const harness = await renderActions({
      success: false,
      error: "Publishing failed",
      code: "conflict",
    });

    const outcome = await harness.actions().performLifecycleStep({
      entityType: "post",
      entityId: "p1",
      step: queue,
    });

    expect(outcome).toEqual({
      success: false,
      error: "Publishing failed",
      code: "conflict",
    });
    expect(harness.opened).toEqual([]);
  });

  it("refuses a declarative action without an active workspace", async () => {
    const harness = await renderActions({ ok: true });

    let caught: unknown;
    try {
      await harness.actions().performDeclarativeAction(refreshAction);
    } catch (error) {
      caught = error;
    }

    expect(caughtError(caught).message).toBe(
      "Declarative workspace is unavailable",
    );
  });

  it("does not refresh project records for a proposal awaiting approval", async () => {
    const queryClient = createStudioQueryClient();
    const key = ["studio", "project-home", "alex", "projects"];
    queryClient.setQueryData(key, []);
    const prepared = {
      kind: "prepared-confirmation",
      summary: "Move one card",
      token: "review",
    };
    const harness = await renderActions(prepared, {
      activeWorkspaceId: "action-board:board",
      queryClient,
    });
    expect(
      await harness.actions().performDeclarativeAction({
        ...refreshAction,
        invocation: { mode: "prepare" },
      }),
    ).toEqual(prepared);
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(false);
  });

  it("dispatches a declarative action to the active workspace", async () => {
    const harness = await renderActions(
      { ok: true },
      { activeWorkspaceId: "inbox" },
    );

    const outcome = await harness
      .actions()
      .performDeclarativeAction(refreshAction);

    expect(harness.dispatched).toEqual([
      { workspaceId: "inbox", action: refreshAction },
    ]);
    expect(outcome).toEqual({ ok: true });
  });
});
