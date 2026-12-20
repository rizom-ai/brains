import { afterEach, describe, expect, it } from "bun:test";
import {
  createPluginHarness,
  type PluginTestHarness,
  recordStudioWorkspaces,
} from "@brains/plugins/test";
import {
  instantiatePluginPackageDefinition,
  internalFullScope,
  type Plugin,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "@brains/plugins";
import { computeContentHash } from "@brains/utils/hash";
import { setPieces } from "@brains/paperstage-format";
import { z } from "@brains/utils/zod";
import paperstagePackage, {
  paperstageDrawnPiecesPackage,
  paperstagePiecePackage,
  paperstageSetPackage,
} from "../src";

const harnesses: PluginTestHarness<Plugin>[] = [];
afterEach(async () => {
  for (const harness of harnesses.splice(0)) await harness.reset();
});

const LIGHTHOUSE = "drawn-a1b2c3d4e5f6a1b2c3d4";
const HILLS = "drawn-b1b2c3d4e5f6a1b2c3d4";

function owner(): StudioWorkspaceActor {
  return {
    interfaceType: "studio",
    userId: "owner",
    actor: { kind: "user", userId: "owner" },
    userPermissionLevel: "admin",
    visibilityScope: "restricted",
    isAnchor: true,
  };
}

function record(
  entityType: string,
  id: string,
  content: string,
  metadata: Record<string, unknown>,
  created: string,
): Parameters<
  ReturnType<PluginTestHarness<Plugin>["getMockShell"]>["addEntities"]
>[0][number] {
  return {
    id,
    entityType,
    content,
    metadata,
    contentHash: computeContentHash(content),
    visibility: "public",
    created,
    updated: created,
  };
}

const viewSchema = z.object({
  view: z.object({
    title: z.string(),
    blocks: z.array(
      z.object({
        type: z.string(),
        presentation: z.string().optional(),
        filter: z
          .object({
            options: z.array(
              z.object({ value: z.string(), count: z.number() }),
            ),
          })
          .optional(),
        items: z.array(
          z.object({
            id: z.string(),
            title: z.string(),
            metadata: z.array(z.string()).optional(),
            filterValues: z.array(z.string()).optional(),
            picture: z.object({ src: z.string(), alt: z.string() }).optional(),
            actions: z
              .array(
                z.object({
                  actionId: z.string(),
                  label: z.string(),
                  input: z.unknown(),
                  form: z.unknown().optional(),
                }),
              )
              .optional(),
          }),
        ),
      }),
    ),
  }),
});

async function studio(): Promise<{
  workspace: StudioWorkspaceRegistration;
  view(): Promise<z.output<typeof viewSchema>["view"]>;
  act(request: Record<string, unknown>): Promise<unknown>;
  set(id: string): Promise<string | undefined>;
  tool(name: string, input: Record<string, unknown>): Promise<unknown>;
}> {
  const harness = createPluginHarness<Plugin>({
    logContext: "paperstage-drawn-pieces-test",
    // The owner, signed in.
    resolvePrincipal: async () => ({
      userId: "owner",
      permissionLevel: "admin",
    }),
  });
  harnesses.push(harness);
  const shell = harness.getMockShell();
  const { registered: workspaces } = recordStudioWorkspaces(shell, {
    host: () => "/studio/drawn",
  });
  const install = (
    definition: Parameters<typeof instantiatePluginPackageDefinition>[0],
    pluginId: string,
  ): Plugin[] =>
    instantiatePluginPackageDefinition(
      definition,
      {},
      { name: "@brains/paperstage", version: "0.0.0-test" },
      { pluginId },
    );
  const plugins = [
    ...install(paperstagePackage, "paperstage"),
    ...install(paperstageSetPackage, "paperstage-set"),
    ...install(paperstagePiecePackage, "paperstage-piece"),
    ...install(paperstageDrawnPiecesPackage, "paperstage-drawn-pieces"),
  ];
  for (const plugin of plugins) await harness.installPlugin(plugin);
  for (const plugin of plugins) await plugin.finalizeRegistration?.();
  shell.addEntities([
    record(
      "paperstage-piece",
      LIGHTHOUSE,
      `asset://sha256/${"a".repeat(64)}`,
      {
        prompt: "A lighthouse on a rock",
        stage: "night",
        kind: "piece",
        mediaType: "image/webp",
        format: "webp",
        width: 512,
        height: 512,
      },
      "2026-12-10T10:00:00.000Z",
    ),
    record(
      "paperstage-piece",
      HILLS,
      `asset://sha256/${"b".repeat(64)}`,
      {
        prompt: "Rolling hills",
        stage: "paper",
        kind: "strip",
        depth: "back",
        mediaType: "image/webp",
        format: "webp",
        width: 1024,
        height: 300,
      },
      "2026-12-11T10:00:00.000Z",
    ),
    // A drawing of the lighthouse in another family: not a piece of its own.
    record(
      "paperstage-piece",
      `${LIGHTHOUSE}--print`,
      `asset://sha256/${"c".repeat(64)}`,
      {
        family: "print",
        from: LIGHTHOUSE,
        mediaType: "image/webp",
        format: "webp",
        width: 1024,
        height: 1024,
      },
      "2026-12-11T11:00:00.000Z",
    ),
    record(
      "paperstage-set",
      "people",
      "# People\n\n![A cook](entity://image/cook)\n",
      { title: "People", status: "published", stages: [] },
      "2026-12-01T00:00:00.000Z",
    ),
    record(
      "paperstage-set",
      "nature",
      `![Rolling hills](entity://paperstage-piece/${HILLS})\n`,
      { title: "Nature", status: "draft", stages: [] },
      "2026-12-01T00:00:00.000Z",
    ),
    record(
      "paperstage",
      "harbor-talk",
      `# Harbor\n\n<!-- .actor: src="${LIGHTHOUSE}" alt="A lighthouse" -->\n`,
      { title: "Harbor", slug: "harbor", status: "draft" },
      "2026-12-10T11:00:00.000Z",
    ),
  ]);
  const workspace = workspaces.find(
    (registered) => registered.id === "paperstage-drawn-pieces:drawn-pieces",
  );
  if (!workspace) throw new Error("No Drawn pieces workspace");
  const signal = (): AbortSignal => new AbortController().signal;
  return {
    workspace,
    view: async () =>
      viewSchema.parse(await workspace.dataProvider(owner(), {}, signal()))
        .view,
    act: async (request): Promise<unknown> => {
      if (!workspace.actionHandler) throw new Error("No actions");
      return workspace.actionHandler(request, owner(), signal());
    },
    tool: (name, input) =>
      harness.executeTool(name, input, {
        interfaceType: "mcp",
        actor: { kind: "user", userId: "owner" },
        userPermissionLevel: "admin",
      }),
    set: async (id) =>
      (
        await harness.getEntityService().getEntityRaw({
          entityType: "paperstage-set",
          id,
          visibilityScope: internalFullScope("test reads a set"),
        })
      )?.content,
  };
}

async function addToShelf(
  state: Awaited<ReturnType<typeof studio>>,
  input: { pieceId: string; setId: string },
): Promise<{ summary: string; result: unknown }> {
  const prepared = z
    .object({ token: z.string(), summary: z.string() })
    .parse(
      await state.act({ actionId: "add-to-shelf", input, mode: "prepare" }),
    );
  return {
    summary: prepared.summary,
    result: await state.act({
      actionId: "add-to-shelf",
      input,
      confirmationToken: prepared.token,
    }),
  };
}

describe("Drawn pieces in Studio", () => {
  it("is the owner's page, under Library", async () => {
    const { workspace } = await studio();
    expect(workspace).toMatchObject({
      label: "Drawn pieces",
      permission: "admin",
      section: "library",
    });
  });

  it("shows each piece newest first: its picture, what was asked, its stage, its shelves and its talks", async () => {
    const state = await studio();
    const [list] = (await state.view()).blocks;
    expect(list?.presentation).toBe("gallery");
    expect(list?.items.map((item) => item.id)).toEqual([HILLS, LIGHTHOUSE]);
    const [hills, lighthouse] = list?.items ?? [];
    expect(lighthouse).toMatchObject({
      title: "A lighthouse on a rock",
      picture: {
        src: `/paperstage/drawn/${LIGHTHOUSE}.webp`,
        alt: "A lighthouse on a rock",
      },
      filterValues: ["shown"],
    });
    expect(lighthouse?.metadata).toContain("Night");
    expect(lighthouse?.metadata).toContain("Used in Harbor");
    expect(hills?.metadata).toContain("Strip, back");
    expect(hills?.metadata).toContain("On Nature");
  });

  it("offers only the shelves a piece is not on yet", async () => {
    const state = await studio();
    const [list] = (await state.view()).blocks;
    const shelvesOffered = (id: string): unknown =>
      list?.items
        .find((item) => item.id === id)
        ?.actions?.find((action) => action.actionId === "add-to-shelf")?.form;
    expect(JSON.stringify(shelvesOffered(LIGHTHOUSE))).toContain("Nature");
    expect(JSON.stringify(shelvesOffered(HILLS))).not.toContain("Nature");
    expect(JSON.stringify(shelvesOffered(HILLS))).toContain("People");
  });

  it("adds a piece to a shelf as an edit of the set, after the owner confirms", async () => {
    const state = await studio();
    const { summary, result } = await addToShelf(state, {
      pieceId: LIGHTHOUSE,
      setId: "people",
    });
    expect(summary).toContain('"A lighthouse on a rock"');
    expect(summary).toContain("People");
    expect(result).toEqual({ added: true });
    const content = (await state.set("people")) ?? "";
    expect(setPieces(content).map((piece) => piece.id)).toEqual([
      "cook",
      LIGHTHOUSE,
    ]);
    const lighthouse = (await state.view()).blocks[0]?.items.find(
      (item) => item.id === LIGHTHOUSE,
    );
    expect(lighthouse?.metadata).toContain("On People");
  });

  it("refuses a shelf that does not exist", async () => {
    const state = await studio();
    await expect(
      state.act({
        actionId: "add-to-shelf",
        input: { pieceId: LIGHTHOUSE, setId: "nowhere" },
        mode: "prepare",
      }),
    ).rejects.toThrow();
  });

  it("hides a piece from the list, and shows it again", async () => {
    const state = await studio();
    await state.act({ actionId: "hide", input: { pieceId: LIGHTHOUSE } });
    let [list] = (await state.view()).blocks;
    const hidden = list?.items.find((item) => item.id === LIGHTHOUSE);
    expect(hidden?.filterValues).toEqual(["hidden"]);
    expect(hidden?.actions?.map((action) => action.actionId)).toEqual(["show"]);
    expect(list?.filter?.options).toEqual([
      expect.objectContaining({ value: "shown", count: 1 }),
      expect.objectContaining({ value: "hidden", count: 1 }),
    ]);

    await state.act({ actionId: "show", input: { pieceId: LIGHTHOUSE } });
    [list] = (await state.view()).blocks;
    expect(
      list?.items.find((item) => item.id === LIGHTHOUSE)?.filterValues,
    ).toEqual(["shown"]);
  });
});

describe("Drawn pieces for the owner's agent", () => {
  it("reads the pieces and hides one, as Studio does", async () => {
    const state = await studio();
    const pieces = z.object({
      success: z.literal(true),
      data: z.object({
        pieces: z.array(z.object({ id: z.string(), hidden: z.boolean() })),
      }),
    });
    const before = pieces.parse(
      await state.tool("paperstage-drawn-pieces_list", {}),
    );
    expect(before.data.pieces.map(({ id }) => id)).toContain(LIGHTHOUSE);

    await state.tool("paperstage-drawn-pieces_act", {
      action: "hide",
      items: [{ pieceId: LIGHTHOUSE }],
    });
    const after = pieces.parse(
      await state.tool("paperstage-drawn-pieces_list", {}),
    );
    expect(after.data.pieces.find(({ id }) => id === LIGHTHOUSE)?.hidden).toBe(
      true,
    );
  });

  it("asks before putting a piece on a shelf", async () => {
    const state = await studio();
    const before = await state.set("people");
    expect(
      await state.tool("paperstage-drawn-pieces_act", {
        action: "add-to-shelf",
        items: [{ pieceId: LIGHTHOUSE, setId: "people" }],
      }),
    ).toMatchObject({ needsConfirmation: true });
    expect(await state.set("people")).toBe(before);
  });
});
