import { z } from "@brains/utils/zod";
import { studioPageContextContract } from "@brains/contracts";
import { expect, it } from "bun:test";
import { MockLanguageModelV3 } from "ai/test";
import {
  MockLoadAIService,
  MockLoadTracker,
} from "./helpers/mocked-ai-load-services";
import { authServiceOf } from "@brains/auth-service";
import { createTestDirectory } from "@brains/test-utils";
import { generateMarkdown } from "@brains/utils/markdown-frontmatter";
import {
  CARD_LIBRARY,
  OPPORTUNITY_LIBRARY,
  registerCardLibrary,
  registerOpportunityLibrary,
} from "./helpers/entry-libraries";
import { createFullPresetApp, fullPresetYaml } from "./helpers/full-preset-app";

it("keeps exact project membership across signed-in Studio, the Board and Memory", async () => {
  const directory = await createTestDirectory();
  // Only the language model is scripted: the Chat route, session, agent,
  // caller resolution, tool registration and evidence reads are real.
  let requested: Record<string, string> = {};
  let result: string;
  let question: string;
  let call = 0;
  type Reply = Awaited<ReturnType<MockLanguageModelV3["doGenerate"]>>;
  const model = new MockLanguageModelV3({
    doGenerate: async ({ prompt }): Promise<Reply> => {
      const turn = prompt.slice(prompt.map((p) => p.role).lastIndexOf("user"));
      const tools = turn.filter((p) => p.role === "tool");
      const usage = {
        inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 1, text: 1, reasoning: 0 },
      };
      if (tools.length) {
        result = JSON.stringify(tools);
        return {
          content: [{ type: "text", text: "Review complete." }],
          finishReason: { unified: "stop", raw: "stop" },
          usage,
          warnings: [],
        };
      }
      question = JSON.stringify(turn);
      return {
        content: [
          {
            type: "tool-call",
            toolCallId: `review-${++call}`,
            toolName: "studio_project-review",
            input: JSON.stringify(requested),
          },
        ],
        finishReason: { unified: "tool-calls", raw: "tool-calls" },
        usage,
        warnings: [],
      };
    },
  });
  const brain = (withModel: boolean): ReturnType<typeof createFullPresetApp> =>
    createFullPresetApp(
      directory.dir,
      fullPresetYaml +
        `  action-board:\n    projectGrouping: initiatives\nadd: [action-board, opportunity, calendar]\n`,
      (config) => ({
        ...config,
        shellConfig: {
          ...config.shellConfig,
          encryptionKey: crypto.randomUUID(),
          // This test reads exact membership, not a remote vector index.
          embedding: { enabled: false },
        },
      }),
      withModel
        ? {
            aiService: new MockLoadAIService(new MockLoadTracker(), {
              delayMs: 0,
              model,
            }),
          }
        : undefined,
    );
  await brain(false).migrate();
  const app = brain(true);
  try {
    await app.initialize(
      { mode: "startup-check" },
      { migrationsCompleted: true },
    );
    const shell = app.getShell(),
      service = shell.getEntityService(),
      auth = authServiceOf(shell.getAuthRegistry());
    await service.ensureGroupingsReady();
    registerCardLibrary(shell);
    registerOpportunityLibrary(shell);
    const routes = shell.getPluginWebRoutes();
    const users = new Map<string, string>();
    async function signIn(
      displayName: string,
      role: "admin" | "trusted",
    ): Promise<string> {
      const user = await auth.createUser({ displayName, role });
      users.set(role, user.userId);
      return (
        (await auth.createAuthSession(user.userId)).cookie.split(";")[0] ?? ""
      );
    }
    const admin = await signIn("Project lead", "admin"),
      member = await signIn("Team member", "trusted");
    const request = async (
      cookie: string,
      path: string,
      body?: unknown,
      method = body ? "POST" : "GET",
      actor = users.get(cookie === admin ? "admin" : "trusted") ?? "",
    ): Promise<Response> => {
      const url = new URL(
        path.startsWith("/api/chat") ? path : "/studio/api/" + path,
        "https://studio.test",
      );
      const route = routes.find(
        (r) => r.fullPath === url.pathname && r.definition.method === method,
      );
      if (!route) throw new Error(`Missing ${method} ${path}`);
      return route.definition.handler(
        new Request(url, {
          method,
          headers: {
            cookie,
            "X-Studio-Principal": actor,
            origin: url.origin,
            "content-type": "application/json",
          },
          ...(body !== undefined && { body: JSON.stringify(body) }),
        }),
      );
    };
    const value = "Harbor + Fair #2";
    const create = await request(admin, "entities", {
      entityType: "project",
      frontmatter: {
        title: "Tender",
        goal: "Submit on time",
        phase: "active",
        grouping: "initiatives",
        value,
        visibility: "shared",
      },
    });
    expect(create.status, await create.clone().text()).toBe(201);
    const project = z
      .object({ entityId: z.string() })
      .parse(await create.json()).entityId;
    const board = "action-board:board";
    await service.createEntityFromMarkdown({
      input: {
        id: "offer",
        entityType: "opportunity",
        markdown: generateMarkdown(
          {
            title: "A differently named grant",
            status: "watch",
            kind: "grant",
            applicant: "foundation",
            visibility: "restricted",
            nextStep: "Review the terms",
          },
          "Keep these terms.",
        ),
      },
    });
    const opened = await request(admin, "entities?type=opportunity&id=offer");
    const { entity } = z
      .object({
        entity: z.object({
          contentHash: z.string(),
          frontmatter: z.record(z.string(), z.unknown()),
          body: z.string(),
        }),
      })
      .parse(await opened.json());
    const linked = await request(
      admin,
      "entities",
      {
        id: "offer",
        entityType: "opportunity",
        baseContentHash: entity.contentHash,
        body: entity.body,
        frontmatter: {
          ...entity.frontmatter,
          status: "in",
          initiatives: [value],
        },
      },
      "PUT",
    );
    expect(linked.status, await linked.clone().text()).toBe(200);
    const card = await request(admin, "workspace", {
      id: board,
      action: {
        actionId: "create",
        input: { title: "Review budget", project: value },
      },
    });
    expect(card.status, await card.clone().text()).toBe(200);
    for (const [id, visibility] of [
      ["choose", "shared"],
      ["secret", "restricted"],
    ] as const) {
      await service.createEntityFromMarkdown({
        input: {
          id,
          entityType: "decision",
          markdown: generateMarkdown(
            { initiatives: [value], visibility, status: "active" },
            `# ${id}\n\nThe budget is agreed.`,
          ),
        },
      });
    }
    const query = new URLSearchParams({ grouping: "initiatives", value });
    const members = await request(member, `groups/members?${query}`);
    expect(members.status, await members.clone().text()).toBe(200);
    const page = z.object({
      total: z.number(),
      entities: z.array(
        z.object({
          id: z.string(),
          entityType: z.string(),
          frontmatter: z.record(z.string(), z.unknown()),
        }),
      ),
    });
    const visible = page.parse(await members.json());
    expect(visible.total).toBe(2);
    expect(visible.entities.map((row) => row.entityType).sort()).toEqual([
      "action-item",
      "decision",
    ]);
    const all = page.parse(
      await (await request(admin, `groups/members?${query}`)).json(),
    );
    expect(all.total).toBe(4);
    expect(
      all.entities.find((row) => row.id === "offer")?.frontmatter,
    ).toMatchObject({ nextStep: "Review the terms", status: "in" });
    const id = visible.entities.find(
      (row) => row.entityType === "action-item",
    )?.id;
    if (!id) throw new Error("Missing action item");
    // The title is another project's exact value. Even with equal titles, a
    // brief only identifies its own binding and never grants access to rows.
    const otherBrief = await request(admin, "entities", {
      entityType: "project",
      frontmatter: {
        title: "Tender",
        goal: "Another application",
        phase: "active",
        grouping: "initiatives",
        value: "Tender",
        visibility: "restricted",
      },
    });
    expect(otherBrief.status, await otherBrief.clone().text()).toBe(201);
    const otherId = z
      .object({ entityId: z.string() })
      .parse(await otherBrief.json()).entityId;
    const otherCard = await request(admin, "workspace", {
      id: board,
      action: {
        actionId: "create",
        input: { title: "Wrong project", project: "Tender" },
      },
    });
    expect(otherCard.status, await otherCard.clone().text()).toBe(200);
    const evidence = async (
      role: "admin" | "trusted",
      mode = "sources",
      opportunity?: string,
      focus?: string,
      acrossProjects?: boolean,
    ): Promise<unknown> => {
      const read = shell
        .getMCPService()
        .listTools()
        .find(({ tool }) => tool.name === "studio_project-review");
      if (!read) throw new Error("Missing project review");
      return read.tool.handler(
        {
          project,
          mode,
          ...(opportunity && { opportunity }),
          ...(focus && { focus }),
          // A model says it is not wanted as readily as it leaves it out.
          acrossProjects: acrossProjects ?? false,
        },
        {
          interfaceType: "mcp",
          actor: { kind: "user", userId: users.get(role) ?? "" },
          userPermissionLevel: role,
        },
      );
    };
    for (const [entityType, fields] of [
      ["review", { status: "reviewed", kind: "retrospective" }],
      [
        "assignment",
        { status: "completed", owner: [`user:${users.get("trusted")}`] },
      ],
    ] as const) {
      const saved = await request(admin, "entities", {
        entityType,
        frontmatter: {
          title: `Wetlands ${entityType}`,
          visibility: "shared",
          initiatives: ["Tender"],
          ...fields,
        },
        body: "Map the marsh before winter.",
      });
      expect(saved.status, await saved.clone().text()).toBe(201);
    }
    await service.createEntityFromMarkdown({
      input: {
        id: "wetland-fund",
        entityType: "opportunity",
        markdown: generateMarkdown(
          {
            title: "Wetlands fund",
            status: "lost",
            kind: "grant",
            applicant: "foundation",
            visibility: "restricted",
            initiatives: ["Tender"],
          },
          "Requested support for fieldwork.",
        ),
      },
    });
    for (const mode of ["experience", "contributors"]) {
      expect(
        await evidence("admin", mode, undefined, "wetlands"),
      ).toMatchObject({ success: true, data: { total: 0, sources: [] } });
      const matches = await evidence(
        "admin",
        mode,
        undefined,
        "wetlands",
        true,
      );
      expect(matches).toMatchObject({
        success: true,
        data: { mode, complete: false, assessment: "not assessed" },
      });
      expect(JSON.stringify(matches)).toContain(
        mode === "contributors" ? "Completed assignment" : "Opportunity · lost",
      );
      expect(JSON.stringify(matches)).toContain("Map the marsh before winter.");
      const hidden = await evidence(
        "trusted",
        mode,
        undefined,
        "wetlands",
        true,
      );
      expect(hidden).toMatchObject({
        success: true,
        data: { total: 0, points: [], sources: [] },
      });
      expect(JSON.stringify(hidden)).not.toContain("Wetlands");
    }
    const sharedEvidence = await evidence("trusted");
    expect(sharedEvidence).toMatchObject({
      success: true,
      data: { complete: true },
    });
    expect(JSON.stringify(sharedEvidence)).toContain("Review budget");
    expect(JSON.stringify(sharedEvidence)).not.toContain(
      "A differently named grant",
    );
    expect(JSON.stringify(sharedEvidence)).not.toContain("Wrong project");
    expect(JSON.stringify(await evidence("admin"))).toContain(
      "A differently named grant",
    );
    expect(
      shell
        .getMCPService()
        .listAgentToolsForPermissionLevel("trusted")
        .some(({ tool }) => tool.name === "studio_project-review"),
    ).toBe(true);
    const generate = shell.generateObject;
    let reads = 0;
    let evidencePrompt = "";
    shell.generateObject = async <T>(
      prompt: string,
      schema: { parse(value: unknown): T },
    ): Promise<{ object: T }> => {
      reads++;
      evidencePrompt = prompt;
      if (reads === 7) {
        expect(prompt).toContain("Use a shorter sentence.");
        expect(prompt).toContain("We intend to submit on time.");
      }
      expect(prompt).not.toContain("Wrong project");
      const citations = [{ source: 1, quote: "Submit on time" }];
      const writing =
        prompt.includes('"mode":"revise"') ||
        (prompt.includes('"mode":"draft"') && reads > 3);
      return {
        object: schema.parse({
          issues: [],
          points: [{ text: "We aim to submit on time.", evidence: citations }],
          requirements: [
            {
              requirement: "Keep these terms.",
              finding: writing
                ? "Submission goal recorded"
                : "No confirmation yet",
              state: writing ? "supported" : "gap",
              evidence: writing ? citations : [],
              draft: writing
                ? reads === 7
                  ? "Submit promptly."
                  : "We intend to submit on time."
                : "Unverified promise",
            },
          ],
        }),
      };
    };
    try {
      expect(await evidence("trusted", "draft", "offer")).toMatchObject({
        success: false,
      });
      expect(await evidence("admin", "draft", "missing")).toMatchObject({
        success: false,
      });
      expect(reads).toBe(0);
      expect(await evidence("trusted", "summary")).toMatchObject({
        success: true,
        data: {
          points: [{ text: "We aim to submit on time." }],
          requirements: [],
        },
      });
      expect(await evidence("admin", "readiness", "offer")).toMatchObject({
        success: true,
        data: { assessment: "gaps" },
      });
      const proposal = await evidence("admin", "draft", "offer");
      expect(proposal).toMatchObject({
        success: true,
        data: {
          requirements: [{ draft: "[Needs review: No confirmation yet]" }],
        },
      });
      expect(JSON.stringify(proposal)).not.toContain("Unverified promise");
      expect(reads).toBe(3);
      const openedThread = await request(admin, "/api/chat/context-sessions", {
        version: 1,
        sourceId: "studio-entry",
        itemId: `project:${project}`,
        titleSeed: "Tender",
      });
      expect(openedThread.status, await openedThread.clone().text()).toBe(200);
      const { conversationId } = z
        .object({ conversationId: z.string() })
        .parse(await openedThread.json());
      const style = (revision: number, choices: string[]): Promise<Response> =>
        request(admin, "room-plan", {
          expectedUserId: users.get("admin"),
          plan: {
            kind: "review-style",
            session: conversationId,
            save: { revision, choices },
          },
        });
      expect((await style(0, ["concise"])).status).toBe(200);
      for (const [mode, text, expected] of [
        ["summary", "What is happening?", "We aim to submit on time."],
        ["readiness", "Are we ready for the grant?", "No confirmation yet"],
        ["draft", "Draft it for review.", "We intend to submit on time."],
      ] as const) {
        requested = {
          project,
          mode,
          ...(mode === "summary"
            ? { request: "Has the port confirmed?", colleague: "Sam" }
            : { opportunity: "offer" }),
        };
        result = "";
        question = "";
        const response = await request(admin, "/api/chat", {
          id: conversationId,
          messages: [{ role: "user", parts: [{ type: "text", text }] }],
        });
        const stream = await response.text();
        expect(response.status, stream).toBe(200);
        expect(result, stream.slice(-420)).toContain(expected);
        expect(evidencePrompt.includes("Keep answers short")).toBe(
          mode === "summary",
        );
        // The person reads the answer, so it is told as well.
        expect(result.includes("at most 80 words")).toBe(mode === "summary");
        if (mode === "summary") expect((await style(1, [])).status).toBe(200);
        expect(question).toContain(project);
        expect(question).toContain("studio_project-review");
        expect(stream).toContain("Review complete.");
        // Preparing a message is never reported as having sent it.
        if (mode === "summary") {
          expect(result).toContain("NOT SENT");
          expect(result).toContain("below this answer");
        } else expect(result).not.toContain("NOT SENT");
        expect(result).not.toContain("Wrong project");
        expect(result).not.toContain("Unverified promise");
        if (mode === "draft") {
          expect(result).toContain("newlyVisible");
          expect(result).toContain("collaboration");
          const event = stream
            .split("\n")
            .find(
              (line) =>
                line.startsWith("data: ") &&
                line.includes("data-tool-result") &&
                line.includes("collaboration"),
            );
          if (!event) throw new Error("Missing live project review");
          const live = z
            .object({
              data: z.object({
                toolName: z.literal("studio_project-review"),
                data: z.object({
                  collaboration: z.object({
                    project: z.literal(project),
                    opportunity: z.literal("offer"),
                  }),
                }),
              }),
            })
            .parse(JSON.parse(event.slice(6)));
          expect(live.data.data.collaboration.project).toBe(project);
          const first = Date.now() + 3600000;
          const plan = {
            kind: "monitor",
            project,
            revision: 0,
            first,
            weekly: first,
            follow: {
              session: conversationId,
              sources: [{ entityType: "opportunity", id: "offer" }],
            },
          };
          const enrolled = await request(admin, "room-plan", {
            expectedUserId: users.get("admin"),
            plan,
          });
          expect(enrolled.status, await enrolled.clone().text()).toBe(200);
          const monitoring = z
            .object({
              monitoring: z.object({
                id: z.uuid(),
                session: z.literal(conversationId),
              }),
            })
            .parse(await enrolled.json()).monitoring;
          expect(
            (
              await request(admin, "room-plan", {
                expectedUserId: users.get("admin"),
                plan: { kind: "unmonitor", revision: 1, id: monitoring.id },
              })
            ).status,
          ).toBe(200);
        }
      }
      expect(reads).toBe(6);
      requested = {
        project,
        mode: "revise",
        opportunity: "offer",
        instruction: "Use a shorter sentence.",
      };
      result = "";
      const revision = await request(admin, "/api/chat", {
        id: conversationId,
        messages: [
          {
            role: "user",
            parts: [{ type: "text", text: "Use a shorter sentence." }],
          },
        ],
      });
      expect(await revision.text()).toContain("Review complete.");
      expect(result).toContain("Submit promptly.");
      expect(reads).toBe(7);
      // A fluent rewrite must not silently drop or replace a requirement.
      const grounded = shell.generateObject;
      shell.generateObject = async <T>(
        _prompt: string,
        schema: { parse(value: unknown): T },
      ): Promise<{ object: T }> => ({
        object: schema.parse({
          issues: [],
          points: [
            {
              text: "Orphan rewrite",
              evidence: [{ source: 1, quote: "Submit on time" }],
            },
          ],
          requirements: [],
        }),
      });
      result = "";
      const dropped = await request(admin, "/api/chat", {
        id: conversationId,
        messages: [
          { role: "user", parts: [{ type: "text", text: "Shorter still." }] },
        ],
      });
      await dropped.text();
      expect(result).not.toContain("Orphan rewrite");
      shell.generateObject = grounded;
      requested = { project, mode: "changes" };
      result = "";
      const unchanged = await request(admin, "/api/chat", {
        id: conversationId,
        messages: [
          {
            role: "user",
            parts: [{ type: "text", text: "Anything different?" }],
          },
        ],
      });
      expect(await unchanged.text()).toContain("Review complete.");
      expect(result).toContain("No visible changes");
      expect(reads).toBe(7);
      requested = { project, mode: "reassess", opportunity: "offer" };
      result = "";
      const reassessed = await request(admin, "/api/chat", {
        id: conversationId,
        messages: [
          {
            role: "user",
            parts: [{ type: "text", text: "Reassess the grant." }],
          },
        ],
      });
      expect(await reassessed.text()).toContain("Review complete.");
      expect(result).toContain("transitions");
      expect(result).toContain("No confirmation yet");
      expect(await evidence("admin", "reassess", "offer")).toMatchObject({
        success: false,
      });
      const slug = `application-${crypto.randomUUID()}`;
      const copy = await request(admin, "entities", {
        entityType: "note",
        idPath: [slug],
        frontmatter: {
          title: "Application · Harbor",
          visibility: "restricted",
        },
        body: "Private revised wording",
      });
      expect(copy.status, await copy.clone().text()).toBe(201);
      expect(await copy.json()).toMatchObject({ entityId: slug });
      const current = z
        .object({
          entity: z.object({
            body: z.string(),
            contentHash: z.string(),
            frontmatter: z.record(z.string(), z.unknown()),
          }),
        })
        .parse(
          await (
            await request(admin, "entities?type=opportunity&id=offer")
          ).json(),
        ).entity;
      const applied = await request(
        admin,
        "entities",
        {
          entityType: "opportunity",
          id: "offer",
          body: current.body,
          baseContentHash: current.contentHash,
          frontmatter: {
            ...current.frontmatter,
            applications: [`note/${slug}`],
          },
        },
        "PUT",
      );
      expect(applied.ok, await applied.clone().text()).toBe(true);
      expect(await applied.json()).toMatchObject({
        entityId: "offer",
        skipped: false,
      });
      const previous = await evidence("admin", "precedent");
      expect(evidencePrompt).toContain("Private revised wording");
      expect(evidencePrompt).toContain('"provenance":"application"');
      expect(previous).toMatchObject({
        success: true,
        data: { assessment: "not assessed" },
      });
      expect(
        JSON.stringify(await evidence("trusted", "precedent")),
      ).not.toContain("Private revised wording");
      expect(evidencePrompt).not.toContain("Private revised wording");
    } finally {
      shell.generateObject = generate;
    }
    const scoped = (
      cookie: string,
      projectId: string,
      extra = "",
    ): Promise<Response> =>
      request(
        cookie,
        `hierarchy?type=action-item&scope=collection&projectId=${encodeURIComponent(projectId)}${extra}`,
      );
    const selected = z.object({
      project: z.object({
        id: z.string(),
        title: z.string(),
        grouping: z.string(),
        value: z.string(),
      }),
      total: z.number(),
      entities: z.array(z.object({ id: z.string() })),
    });
    for (const path of [
      "hierarchy?type=project&scope=collection",
      `hierarchy?type=action-item&scope=collection&projectId=${project}`,
    ]) {
      const stale = await request(
        member,
        path,
        undefined,
        "GET",
        users.get("admin"),
      );
      expect(stale.status).toBe(404);
      expect(await stale.text()).not.toContain("Tender");
    }
    const list = selected.parse(
      await (await scoped(member, project, "&limit=1")).json(),
    );
    expect(list.project).toEqual({
      id: project,
      title: "Tender",
      grouping: "initiatives",
      value,
    });
    expect(list.total).toBe(1);
    expect(list.entities.map((e) => e.id)).toEqual([id]);
    const presentation = `&libraryView=${encodeURIComponent(CARD_LIBRARY)}&presentation=board`;
    const shown = await scoped(member, project, presentation);
    expect(shown.status, await shown.clone().text()).toBe(200);
    expect(await shown.json()).toMatchObject({
      total: 1,
      rows: [{ id, status: "open" }],
    });
    expect(
      await (
        await scoped(member, project, presentation + "&status=done")
      ).json(),
    ).toMatchObject({ total: 0, rows: [] });
    expect((await scoped(member, otherId)).status).toBe(404);
    expect((await scoped(member, otherId, presentation)).status).toBe(404);
    expect((await scoped(member, "Tender")).status).toBe(404);
    expect((await scoped(member, "")).status).toBe(400);
    expect(
      (await scoped(member, project, "&projectId=" + otherId)).status,
    ).toBe(400);
    expect((await scoped(member, project, "&scope=folder")).status).toBe(400);
    const agency = await request(
      admin,
      `hierarchy?type=opportunity&scope=collection&projectId=${project}&libraryView=${encodeURIComponent(OPPORTUNITY_LIBRARY)}&presentation=calendar`,
    );
    expect(await agency.json()).toMatchObject({
      total: 1,
      rows: [{ id: "offer" }],
    });
    const agenda = async (): Promise<string> => {
      const response = await request(
        admin,
        "workspace?id=opportunity-agenda:opportunities",
      );
      expect(response.status, await response.clone().text()).toBe(200);
      return response.text();
    };
    expect(await agenda()).toContain("Tender · 1 to take");
    const filteredAgenda = async (
      project: string,
      view = "list",
      extra = "",
    ): Promise<Response> =>
      request(
        admin,
        `workspace?${new URLSearchParams({ id: "opportunity-agenda:opportunities", view, project })}${extra}`,
      );
    for (const mode of ["list", "board", "agenda"]) {
      expect(await (await filteredAgenda(value, mode)).text()).toContain(
        "A differently named grant",
      );
      expect(await (await filteredAgenda("Tender", mode)).text()).not.toContain(
        "A differently named grant",
      );
    }
    expect(
      (
        await filteredAgenda(
          "Tender",
          "list",
          "&project=" + encodeURIComponent(value),
        )
      ).ok,
    ).toBe(false);
    const askBeside = async (
      role: "admin" | "trusted",
      level = "admin",
    ): Promise<unknown> => {
      const user = (await auth.listUsers()).find(
        (u) => u.userId === users.get(role),
      );
      if (!user) throw new Error("Missing user");
      const response = await shell.getMessageBus().send({
        type: studioPageContextContract.name,
        sender: "web-chat",
        payload: {
          page: "opportunity-agenda:opportunities",
          level,
          query: { view: "board", project: value },
          beside: { userId: user.userId, personId: user.personId },
        },
      });
      return z.object({ data: z.unknown() }).parse(response).data;
    };
    const rendered = z
      .object({ workspace: z.object({ pageVersion: z.string().length(64) }) })
      .parse(await (await filteredAgenda(value, "board")).json());
    expect(await askBeside("admin")).toMatchObject({
      pageVersion: rendered.workspace.pageVersion,
      order: [[{ id: "offer" }]],
      tool: "opportunity-agenda_list",
      input: { project: value, view: "board" },
    });
    expect(await askBeside("trusted")).toBeNull();
    expect(await askBeside("trusted", "trusted")).toBeNull();
    const unknown = await filteredAgenda("unknown");
    expect(unknown.ok).toBe(false);
    // Whoever asked for a name there is none of is told which there are.
    expect(await unknown.text()).toContain("Tender");
    expect((await filteredAgenda("")).ok).toBe(false);
    expect(
      (await filteredAgenda("Tender", "list", "&opportunity=offer")).ok,
    ).toBe(false);
    const take = (cookie: string, project = value): Promise<Response> =>
      request(cookie, "workspace", {
        id: board,
        action: { actionId: "take", input: { id, project } },
      });
    expect((await take(member, "Tender")).ok).toBe(false);
    const claims = await Promise.all([take(admin), take(member)]);
    expect(claims.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await agenda()).toContain("Tender · 0 to take");
    const latest = page.parse(
      await (await request(member, `groups/members?${query}`)).json(),
    );
    expect(
      latest.entities.find((row) => row.id === id)?.frontmatter["assignedTo"],
    ).toHaveLength(1);
    const filtered = await request(
      member,
      `workspace?${new URLSearchParams({ id: board, project: value })}`,
    );
    const forTeam = await filtered.text();
    expect(forTeam).toContain("Review budget");
    // The offer's next step is a task of this project, for who may read it.
    const tasks = async (project: string): Promise<string> =>
      (
        await request(
          admin,
          `workspace?${new URLSearchParams({ id: board, project })}`,
        )
      ).text();
    expect(await tasks(value)).toContain("Review the terms");
    expect(await tasks("Tender")).not.toContain("Review the terms");
    expect(forTeam).not.toContain("Review the terms");
    const openBoard = (projectValue: string, card: string): Promise<Response> =>
      request(
        member,
        `workspace?${new URLSearchParams({ id: board, project: projectValue, projectKey: "initiatives", card })}`,
      );
    const openedBoard = await openBoard(value, id);
    expect(openedBoard.status).toBe(200);
    expect(await openedBoard.text()).toContain("Review budget");
    expect((await openBoard("Tender", id)).ok).toBe(false);
    const memory = await request(
      member,
      `workspace?${new URLSearchParams({ id: "conversation-memory:memory", project: value, selected: "choose" })}`,
    );
    expect(memory.status, await memory.clone().text()).toBe(200);
    const text = await memory.text();
    expect(text).toContain("The budget is agreed.");
    expect(text).not.toContain("secret");
    const other = await request(
      member,
      `workspace?${new URLSearchParams({ id: "conversation-memory:memory", project: "Tender", selected: "choose" })}`,
    );
    expect(other.status).toBe(200);
    expect(await other.text()).not.toContain("The budget is agreed.");
    const decision = z
      .object({ entity: z.object({ contentHash: z.string() }) })
      .parse(
        await (
          await request(member, "entities?type=decision&id=choose")
        ).json(),
      );
    const follow = await request(member, "workspace", {
      id: board,
      action: {
        actionId: "create",
        input: {
          title: "Implement the decision",
          project: value,
          expectedVisibility: "shared",
          sourceDecisionId: "choose",
          sourceDecisionHash: decision.entity.contentHash,
        },
      },
    });
    expect(follow.status, await follow.clone().text()).toBe(200);
    expect(await follow.json()).toMatchObject({ result: {} });
    const after = page.parse(
      await (await request(member, `groups/members?${query}`)).json(),
    );
    expect(after.total).toBe(3);
    for (const [entityType, fields] of [
      ["review", { kind: "meeting", status: "draft" }],
      ["milestone", { target: "2027-07-01", status: "active" }],
      [
        "assignment",
        { status: "in-review", owner: [`user:${users.get("trusted")}`] },
      ],
    ] as const) {
      const frontmatter = {
        title: `Team ${entityType}`,
        initiatives: [value],
        ...fields,
      };
      const body = {
        entityType,
        frontmatter: { ...frontmatter, visibility: "shared" },
        body: "Reviewed with the team.",
      };
      expect((await request(member, "entities", body)).status).toBe(403);
      const result = await request(admin, "entities", body);
      expect(result.status, await result.clone().text()).toBe(201);
      const denied = await request(admin, "entities", {
        entityType,
        frontmatter: {
          ...frontmatter,
          title: `Public ${entityType}`,
          visibility: "public",
        },
        body: "Must not publish.",
      });
      expect(denied.ok).toBe(false);
    }
    const complete = page.parse(
      await (await request(member, `groups/members?${query}`)).json(),
    );
    expect(complete.total).toBe(6);
    const winner = claims[0].ok ? admin : member;
    const openedCard = z
      .object({ entity: z.object({ contentHash: z.string() }) })
      .parse(
        await (
          await request(winner, `entities?type=action-item&id=${id}`)
        ).json(),
      );
    const milestone = complete.entities.find(
      (r) => r.entityType === "milestone",
    )?.id;
    const planned = await request(winner, "workspace", {
      id: board,
      action: {
        actionId: "plan",
        input: {
          id,
          revision: openedCard.entity.contentHash,
          commitment: true,
          project: value,
          dependsOn: [],
          milestone,
        },
      },
    });
    expect(planned.status, await planned.clone().text()).toBe(200);
    const first = Date.now() + 3600000;
    const enrollment = await request(member, "room-plan", {
      expectedUserId: users.get("trusted"),
      plan: { kind: "monitor", project, revision: 0, first, weekly: first },
    });
    expect(enrollment.status, await enrollment.clone().text()).toBe(200);
    const monitor = z
      .object({ monitoring: z.object({ id: z.string() }) })
      .parse(await enrollment.json()).monitoring.id;
    const report = { kind: "report", id: monitor };
    const privateReport = await request(member, "room-plan", {
      expectedUserId: users.get("trusted"),
      plan: report,
    });
    expect(privateReport.status).toBe(200);
    const assignment = complete.entities.find(
      (r) => r.entityType === "assignment",
    );
    expect(assignment?.frontmatter["owner"]).toEqual([
      `user:${users.get("trusted")}`,
    ]);
    const output = await privateReport.json();
    expect(output).toMatchObject({
      report: {
        project,
        current: expect.arrayContaining([
          { reason: "review", id: assignment?.id },
        ]),
      },
    });
    expect(JSON.stringify(output)).not.toContain("Reviewed with the team.");
    expect(JSON.stringify(output)).not.toContain("Keep these terms.");
    expect(
      (
        await request(admin, "room-plan", {
          expectedUserId: users.get("admin"),
          plan: report,
        })
      ).status,
    ).toBe(409);
    const plannedPage = page.parse(
      await (await request(member, `groups/members?${query}`)).json(),
    );
    expect(
      plannedPage.entities.find((row) => row.id === id)?.frontmatter,
    ).toMatchObject({ commitment: true, milestone });
    expect(complete.entities.map((row) => row.entityType).sort()).toEqual([
      "action-item",
      "action-item",
      "assignment",
      "decision",
      "milestone",
      "review",
    ]);
    expect(
      after.entities.find(
        (row) => row.entityType === "action-item" && row.id !== id,
      )?.frontmatter,
    ).toMatchObject({ sourceEntityType: "decision", sourceEntityId: "choose" });
    for (const [eventId, title, membership] of [
      ["harbor-sound", "Harbor recording", value],
      ["other-sound", "Other recording", "Tender"],
    ] as const) {
      await service.createEntityFromMarkdown({
        input: {
          id: eventId,
          entityType: "event",
          markdown: generateMarkdown(
            {
              title,
              visibility: "shared",
              start: "2027-03-15T10:00:00+01:00",
              initiatives: [membership],
            },
            "Recording",
          ),
        },
      });
    }
    const boardPage = (scope: string, chosen: string): Promise<Response> =>
      request(
        member,
        `workspace?${new URLSearchParams({ id: board, projectScope: scope, project: chosen, projectKey: "initiatives" })}`,
      );
    expect((await boardPage(project, "Tender")).status).toBe(404);
    expect(await (await boardPage(project, value)).json()).toMatchObject({
      workspace: {
        project: {
          id: project,
          grouping: "initiatives",
          value,
          title: "Tender",
        },
      },
    });
    const destinations = async (
      reader: typeof member,
      at: string,
    ): Promise<string[]> => {
      const nav = z
        .object({
          workspaces: z.array(
            z.object({ section: z.string().optional(), label: z.string() }),
          ),
        })
        .parse(await (await request(reader, "types")).json());
      return nav.workspaces
        .filter(({ section }) => section === at)
        .map(({ label }) => label);
    };
    expect((await destinations(member, "home")).sort()).toEqual([
      "Activity",
      "Comments",
      "Home",
    ]);
    expect((await destinations(admin, "home")).sort()).toEqual([
      "Activity",
      "Comments",
      "Home",
      "Inbox",
    ]);
    expect((await destinations(member, "work")).sort()).toEqual([
      "Calendar",
      "Projects",
      "Tasks",
      "Work",
    ]);
    expect((await destinations(admin, "work")).sort()).toEqual([
      "Calendar",
      "Opportunities",
      "Projects",
      "Tasks",
      "Work",
    ]);
    const calendar = (projectScope?: string): Promise<Response> =>
      request(
        member,
        `workspace?${new URLSearchParams({ id: "calendar:calendar", month: "2027-03", ...(projectScope && { projectScope }) })}`,
      );
    const allEvents = await (await calendar()).text();
    expect(allEvents).toContain("Harbor recording");
    expect(allEvents).toContain("Other recording");
    const scopedEvents = await (await calendar(project)).text();
    expect(scopedEvents).toContain("Harbor recording");
    expect(scopedEvents).not.toContain("Other recording");
    expect((await calendar(otherId)).status).toBe(404);
    // The days other entries wait for stand beside the events, for whoever
    // may read the entry: a card's for the team, a grant's for Admins.
    for (const [entityType, entryId, fields] of [
      ["action-item", "harbor-budget", { origin: "board" }],
      ["action-item", "other-budget", { origin: "board" }],
      [
        "opportunity",
        "harbor-fund",
        {
          title: "Harbor fund",
          kind: "grant",
          applicant: "foundation",
          deadline: "2027-03-19",
        },
      ],
      [
        "milestone",
        "harbor-opening",
        { title: "Harbor opening", target: "2027-03-26" },
      ],
    ] as const) {
      const card = entityType === "action-item";
      await service.createEntityFromMarkdown({
        input: {
          id: entryId,
          entityType,
          markdown: generateMarkdown(
            {
              ...fields,
              ...(card && {
                capturedAt: "2027-01-04T09:00:00.000Z",
                dueDate: "2027-03-12",
              }),
              status: {
                "action-item": "doing",
                opportunity: "in",
                milestone: "active",
              }[entityType],
              visibility:
                entityType === "opportunity" ? "restricted" : "shared",
              initiatives: [entryId === "other-budget" ? "Tender" : value],
            },
            card
              ? `# Action item: ${entryId} to finish\n\nFinish it.`
              : "Text.",
          ),
        },
      });
    }
    const monthItems = async (
      reader: string,
      projectScope?: string,
    ): Promise<string[]> => {
      const response = await request(
        reader,
        `workspace?${new URLSearchParams({ id: "calendar:calendar", month: "2027-03", show: "deadlines", ...(projectScope && { projectScope }) })}`,
      );
      expect(response.status, await response.clone().text()).toBe(200);
      const drawn = z
        .object({
          workspace: z.object({
            data: z.object({
              view: z.object({
                blocks: z.tuple([
                  z.object({
                    master: z.object({
                      primary: z.tuple([
                        z.looseObject({}),
                        z.object({
                          items: z.array(
                            z.object({
                              day: z.string(),
                              label: z.string(),
                              title: z.string(),
                            }),
                          ),
                        }),
                      ]),
                    }),
                  }),
                ]),
              }),
            }),
          }),
        })
        .parse(await response.json());
      return drawn.workspace.data.view.blocks[0].master.primary[1].items.map(
        ({ day, label, title }) => `${day} ${label}: ${title}`,
      );
    };
    const team = [
      "2027-03-12 Due: harbor-budget to finish",
      "2027-03-12 Due: other-budget to finish",
      "2027-03-26 Milestone: Harbor opening",
    ];
    expect(await monthItems(member)).toEqual(team);
    expect(await monthItems(admin)).toEqual([
      ...team.slice(0, 2),
      "2027-03-19 Deadline: Harbor fund",
      ...team.slice(2),
    ]);
    expect(await monthItems(member, project)).toEqual([
      "2027-03-12 Due: harbor-budget to finish",
      "2027-03-26 Milestone: Harbor opening",
    ]);
    expect(await monthItems(admin, project)).toContain(
      "2027-03-19 Deadline: Harbor fund",
    );
    // A previously valid URL is not a grant. Re-read the brief when reopening it.
    const changeBrief = async (
      patch: Record<string, string>,
    ): Promise<void> => {
      const current = z
        .object({
          entity: z.object({
            contentHash: z.string(),
            frontmatter: z.record(z.string(), z.unknown()),
            body: z.string(),
          }),
        })
        .parse(
          await (
            await request(admin, `entities?type=project&id=${project}`)
          ).json(),
        ).entity;
      const changed = await request(
        admin,
        "entities",
        {
          entityType: "project",
          id: project,
          baseContentHash: current.contentHash,
          body: current.body,
          frontmatter: { ...current.frontmatter, ...patch },
        },
        "PUT",
      );
      expect(changed.status, await changed.clone().text()).toBe(200);
    };
    shell.generateObject = async <T>(
      _prompt: string,
      schema: { parse(value: unknown): T },
    ): Promise<{ object: T }> => {
      await changeBrief({ goal: "Review before submitting" });
      return {
        object: schema.parse({
          issues: [],
          points: [
            {
              text: "Outdated conclusion",
              evidence: [{ source: 1, quote: "Submit on time" }],
            },
          ],
          requirements: [],
        }),
      };
    };
    try {
      const changed = await evidence("admin", "summary");
      expect(changed).toMatchObject({ success: false });
      expect(JSON.stringify(changed)).not.toContain("Outdated conclusion");
      // A different private conversation can compare the same owner's last review,
      // but cannot adopt the previous conversation's application draft.
      const thread = await request(admin, "/api/chat/context-sessions", {
        version: 1,
        sourceId: "studio-project",
        itemId: `${crypto.randomUUID()}:project:${project}`,
        titleSeed: "Later check",
      });
      const { conversationId } = z
        .object({ conversationId: z.string() })
        .parse(await thread.json());
      shell.generateObject = async <T>(
        prompt: string,
        schema: { parse(value: unknown): T },
      ): Promise<{ object: T }> => {
        expect(prompt).toContain('"change":"updated"');
        expect(prompt).not.toContain("Submit promptly.");
        return {
          object: schema.parse({
            issues: [],
            points: [
              {
                text: "The updated brief calls for review.",
                evidence: [{ source: 1, quote: "Review before submitting" }],
              },
            ],
            requirements: [],
          }),
        };
      };
      requested = { project, mode: "changes" };
      result = "";
      const changedTurn = await request(admin, "/api/chat", {
        id: conversationId,
        messages: [
          {
            role: "user",
            parts: [
              { type: "text", text: "What changed since our last review?" },
            ],
          },
        ],
      });
      expect(await changedTurn.text()).toContain("Review complete.");
      expect(result).toContain("The updated brief calls for review.");
    } finally {
      shell.generateObject = generate;
    }
    await changeBrief({ visibility: "restricted" });
    expect(await evidence("trusted")).toMatchObject({ success: false });
    expect((await calendar(project)).status).toBe(404);
    expect((await scoped(member, project)).status).toBe(404);
    expect((await scoped(member, project, presentation)).status).toBe(404);
    expect((await scoped(admin, project, presentation)).status).toBe(200);
    await changeBrief({ phase: "archived" });
    expect(await askBeside("admin")).toBeNull();
    expect(await evidence("admin")).toMatchObject({ success: false });
    expect((await filteredAgenda(value)).ok).toBe(false);
    expect((await scoped(admin, project)).status).toBe(404);
    expect((await scoped(admin, project, presentation)).status).toBe(404);
  } finally {
    await app.stop();
    await directory.cleanup();
  }
}, 30000);
