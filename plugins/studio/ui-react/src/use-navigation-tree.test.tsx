/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { useNavigationTree, type NavigationTree } from "./use-navigation-tree";

let restoreGlobals: RestoreGlobals;
let windowInstance: Window;
let root: Root;

beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    Event: windowInstance.Event,
    CustomEvent: windowInstance.CustomEvent,
  });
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

type At = Parameters<typeof useNavigationTree>[0];

const notes: At = { currentArea: "library", current: "type:note" };

async function harness(): Promise<{
  tree: () => NavigationTree;
  go: (at: At) => Promise<void>;
}> {
  let tree: NavigationTree | undefined;
  const Probe = (at: At): null => {
    tree = useNavigationTree(at);
    return null;
  };
  const go = (at: At): Promise<void> =>
    act(async () => root.render(createElement(Probe, at)));
  await go(notes);
  return {
    tree: (): NavigationTree => {
      if (!tree) throw new Error("Not rendered");
      return tree;
    },
    go,
  };
}

describe("useNavigationTree", () => {
  it("shows the section the open page is in", async () => {
    const { tree, go } = await harness();
    expect(tree().openArea).toBe("library");
    expect(tree().browsing).toBe(false);
    await go({ currentArea: null, current: null });
    expect(tree().openArea).toBeNull();
  });

  it("lists another section, then folds it", async () => {
    const { tree } = await harness();
    await act(async () => tree().toggleArea("brain"));
    expect(tree().openArea).toBe("brain");
    expect(tree().browsing).toBe(true);
    await act(async () => tree().toggleArea("brain"));
    expect(tree().openArea).toBeNull();
    expect(tree().browsing).toBe(false);
    await act(async () => tree().showArea("library"));
    expect(tree().browsing).toBe(true);
    await act(async () => tree().endBrowsing());
    expect(tree().openArea).toBe("library");
    expect(tree().browsing).toBe(false);
  });

  it("keeps the look around until the page changes, Back included", async () => {
    const { tree, go } = await harness();
    await act(async () => tree().toggleArea("publish"));
    await go(notes);
    expect(tree().openArea).toBe("publish");
    await go({ currentArea: "library", current: "type:link" });
    expect(tree().openArea).toBe("library");
    await go(notes);
    expect(tree().openArea).toBe("library");
  });
});
