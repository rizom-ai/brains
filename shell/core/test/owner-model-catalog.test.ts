import { expect, it } from "bun:test";
import { createCatalog, readCatalog } from "../src/owner-model-catalog";
import { createShellConfig } from "../src/config/shellConfig";
import { createTestShellConfig } from "./helpers/test-config";

it("paginates a Google catalog on the fixed origin, filters task methods and never follows provider links", async () => {
  const config = createShellConfig(
    createTestShellConfig("/tmp", {
      ai: {
        model: "gemini-2.5-flash",
        providerKeys: { google: "AIza-example" },
      },
      ownerModels: { model: ["google:*"], imageModel: ["google:*"] },
    }),
  );
  const calls: URL[] = [];
  const catalog = createCatalog(config, async (url, init) => {
    const parsed = new URL(String(url));
    calls.push(parsed);
    if (
      init?.redirect !== "error" ||
      new Headers(init.headers).get("x-goog-api-key") !== "AIza-example"
    )
      throw Error("bad headers");
    return Response.json(
      parsed.search
        ? {
            models: [
              {
                name: "models/gemini-2.5-flash",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/imagen-4.0-generate-001",
                supportedGenerationMethods: ["predict"],
              },
            ],
          }
        : {
            nextPageToken: "https://other.test/?page=2",
            models: [
              { name: "models/gemini-image-preview" },
              {
                name: "models/gemini-text",
                supportedGenerationMethods: ["embedContent"],
              },
              { name: "models/gemini-2.5-pro" },
            ],
          },
    );
  });
  const state = { accounts: {}, choices: {} };
  expect(await catalog.list(state, 0, "model")).toEqual({
    ids: ["google:gemini-2.5-flash", "google:gemini-2.5-pro"],
    failed: [],
  });
  expect(await catalog.list(state, 0, "imageModel")).toEqual({
    ids: ["google:imagen-4.0-generate-001"],
    failed: [],
  });
  expect(calls).toHaveLength(4);
  expect(
    calls.every(
      (url) => url.origin === "https://generativelanguage.googleapis.com",
    ),
  ).toBe(true);
  expect(calls[1]?.searchParams.get("pageToken")).toBe(
    "https://other.test/?page=2",
  );
});

it("uses verified models only for the matching saved account revision and always rechecks a new selection", async () => {
  const config = createShellConfig(
    createTestShellConfig("/tmp", {
      ai: {
        model: "local:chat",
        modelRuntimeUrl: "http://127.0.0.1:9999",
        providerKeys: {},
      },
      ownerModels: { model: ["anthropic:*"] },
    }),
  );
  let calls = 0;
  const catalog = createCatalog(config, async () => {
    calls++;
    return Response.json({ data: [] });
  });
  const state = {
    accounts: { anthropic: { key: "sk-ant-demo", paused: false } },
    choices: {},
  };
  const model = "anthropic:claude-haiku-4-5";
  catalog.remember("anthropic", 2, [{ id: model }]);
  expect(await catalog.list(state, 2, "model")).toEqual({
    ids: [model],
    failed: [],
  });
  expect(calls).toBe(0);
  expect(await catalog.accepts(state, 2, { model })).toBe(false);
  expect(calls).toBe(1);
  expect(await catalog.list(state, 3, "model")).toEqual({
    ids: [],
    failed: [],
  });
  expect(calls).toBe(2);
  state.accounts.anthropic.paused = true;
  expect(await catalog.list(state, 4, "model")).toEqual({
    ids: [],
    failed: [],
  });
  expect(calls).toBe(2);
});

it("bounds repeated cursors and drops malformed model identifiers", async () => {
  let pages = 0;
  const ids = await readCatalog("anthropic", "sk-ant-demo", async () => {
    pages++;
    return Response.json({
      has_more: true,
      last_id: "cursor",
      data: [
        { id: "../../invalid" },
        { id: "claude-sk-ant-demo" },
        { id: "claude-unsafe\nname" },
      ],
    });
  });
  expect(ids).toEqual([]);
  expect(pages).toBeLessThanOrEqual(10);
  expect(pages).toBeGreaterThan(0);
});
