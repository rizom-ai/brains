import { a2aAgentsContract, a2aCallContract } from "@brains/contracts";
import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import {
  createEditorTestShell,
  seedPost,
  createSessionCookie,
  registerPlugin,
  findRoute,
  apiRequest,
} from "./editor-api-fixture";

const suggestionPayloadSchema = z.object({ suggestion: z.string() });
describe("studio editor assistance", () => {
  it("rewrites a selected markdown range through AI without writing entities", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, { id: "hello-world", body: "The original body." });
    const prompts: string[] = [];
    shell.generateObject = async <T>(
      prompt: string,
      schema: z.ZodType<T>,
    ): Promise<{ object: T }> => {
      prompts.push(prompt);
      return {
        object: schema.parse({ suggestion: "A tighter body." }),
      };
    };
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/assist",
      "POST",
    ).handler(
      apiRequest("/studio/api/assist", {
        cookie,
        method: "POST",
        body: {
          entityType: "post",
          id: "hello-world",
          instruction: "tighten this",
          selection: "The original body.",
          body: "The original body.",
          frontmatter: { title: "Hello World" },
        },
      }),
    );
    const payload = suggestionPayloadSchema.parse(await response.json());

    expect(response.status).toBe(200);
    expect(payload.suggestion).toBe("A tighter body.");
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain("tighten this");
    expect(prompts[0]).toContain("Selected markdown");

    const stored = await shell.getEntityService().getEntity({
      entityType: "post",
      id: "hello-world",
    });
    expect(stored?.content).toContain("The original body.");
    expect(stored?.content).not.toContain("A tighter body.");
  });

  it("suggests a body summary and tags without writing entities", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, {
      id: "hello-world",
      body: "A detailed original body.",
    });
    const prompts: string[] = [];
    shell.generateObject = async <T>(
      prompt: string,
      schema: z.ZodType<T>,
    ): Promise<{ object: T }> => {
      prompts.push(prompt);
      return {
        object: schema.parse(
          prompt.includes("Suggest tags")
            ? { suggestions: ["studio", "authoring"] }
            : { suggestion: "A concise summary." },
        ),
      };
    };
    const plugin = await registerPlugin(shell);
    const route = findRoute(plugin, "/studio/api/assist", "POST");

    const summary = await route.handler(
      apiRequest("/studio/api/assist", {
        cookie,
        method: "POST",
        body: {
          variant: "summarize",
          entityType: "post",
          id: "hello-world",
          targetField: "summary",
          body: "A detailed original body.",
          frontmatter: { title: "Hello World" },
        },
      }),
    );
    expect(summary.status).toBe(200);
    expect(await summary.json()).toEqual({
      variant: "summarize",
      targetField: "summary",
      suggestion: "A concise summary.",
    });

    const tags = await route.handler(
      apiRequest("/studio/api/assist", {
        cookie,
        method: "POST",
        body: {
          variant: "tag-suggest",
          entityType: "post",
          id: "hello-world",
          targetField: "tags",
          body: "A detailed original body.",
          frontmatter: { title: "Hello World" },
        },
      }),
    );
    expect(tags.status).toBe(200);
    expect(await tags.json()).toEqual({
      variant: "tag-suggest",
      targetField: "tags",
      suggestions: ["studio", "authoring"],
    });
    expect(prompts).toHaveLength(2);

    const stored = await shell.getEntityService().getEntity({
      entityType: "post",
      id: "hello-world",
    });
    expect(stored?.content).toContain("A detailed original body.");
    expect(stored?.content).not.toContain("A concise summary.");
    expect(stored?.content).not.toContain("authoring");
  });

  it("rejects prompt variants targeting incompatible fields", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, { id: "hello-world", body: "Body" });
    const plugin = await registerPlugin(shell);
    const route = findRoute(plugin, "/studio/api/assist", "POST");

    for (const body of [
      {
        variant: "summarize",
        entityType: "post",
        id: "hello-world",
        targetField: "tags",
        body: "Body",
        frontmatter: { title: "Hello" },
      },
      {
        variant: "tag-suggest",
        entityType: "post",
        id: "hello-world",
        targetField: "title",
        body: "Body",
        frontmatter: { title: "Hello" },
      },
    ]) {
      const response = await route.handler(
        apiRequest("/studio/api/assist", {
          cookie,
          method: "POST",
          body,
        }),
      );
      expect(response.status).toBe(400);
    }
  });

  it("lists approved agents only when the a2a interface answers", async () => {
    const shell = createEditorTestShell();
    await seedPost(shell, { id: "hello-world", body: "The original body." });
    shell.getMessageBus().subscribe(a2aAgentsContract.name, async () => ({
      success: true,
      data: {
        agents: [
          { id: "docs.example", label: "Docs" },
          { id: "review.example", label: "Reviewer" },
        ],
      },
    }));
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(plugin, "/studio/api/agents").handler(
      apiRequest("/studio/api/agents?type=post&id=hello-world", { cookie }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      agents: [
        { id: "docs.example", label: "Docs" },
        { id: "review.example", label: "Reviewer" },
      ],
    });
  });

  it("asks one agent about a selection without writing entities", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    await seedPost(shell, { id: "hello-world", body: "The original body." });
    const calls: unknown[] = [];
    const sources = [
      {
        id: "@docs.example/post/guide",
        source: "entity",
        address: "@docs.example/post/guide",
        url: "https://docs.example/articles/guide",
      },
    ];
    shell.getMessageBus().subscribe(a2aCallContract.name, async (message) => {
      calls.push(message.payload);
      return {
        success: true,
        data: {
          state: "completed",
          response: "The claim is accurate.",
          sources,
        },
      };
    });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/ask-agent",
      "POST",
    ).handler(
      apiRequest("/studio/api/ask-agent", {
        cookie,
        method: "POST",
        body: {
          entityType: "post",
          id: "hello-world",
          agent: "docs.example",
          instruction: "Is this accurate?",
          selection: "The original body.",
        },
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      agentId: "docs.example",
      state: "completed",
      response: "The claim is accurate.",
      sources,
    });
    expect(calls).toEqual([
      expect.objectContaining({
        agent: "docs.example",
        instruction: "Is this accurate?",
        selection: "The original body.",
        entityType: "post",
        entityId: "hello-world",
        actor: expect.objectContaining({ kind: "user" }),
        interfaceType: "studio",
      }),
    ]);
    const stored = await shell.getEntityService().getEntity({
      entityType: "post",
      id: "hello-world",
    });
    expect(stored?.content).toContain("The original body.");
    expect(stored?.content).not.toContain("The claim is accurate.");
  });

  it("answers an agent the a2a handler refuses with the refusal's code and status", async () => {
    const shell = createEditorTestShell();
    await seedPost(shell, { id: "hello-world", body: "Text" });
    shell.getMessageBus().subscribe(a2aCallContract.name, async () => ({
      success: false,
      error: "Agent unknown.example is not saved or approved.",
      code: "permission_denied",
    }));
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/ask-agent",
      "POST",
    ).handler(
      apiRequest("/studio/api/ask-agent", {
        cookie,
        method: "POST",
        body: {
          entityType: "post",
          id: "hello-world",
          agent: "unknown.example",
          instruction: "Review",
          selection: "Text",
        },
      }),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: "Agent unknown.example is not saved or approved.",
      code: "permission_denied",
    });
  });

  it("keeps an a2a failure's diagnostic out of the author's answer", async () => {
    const shell = createEditorTestShell();
    await seedPost(shell, { id: "hello-world", body: "Text" });
    shell.getMessageBus().subscribe(a2aCallContract.name, async () => ({
      success: false,
      error: "socket hang up at 10.0.0.7:443",
    }));
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/ask-agent",
      "POST",
    ).handler(
      apiRequest("/studio/api/ask-agent", {
        cookie,
        method: "POST",
        body: {
          entityType: "post",
          id: "hello-world",
          agent: "approved.example",
          instruction: "Review",
          selection: "Text",
        },
      }),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "The operation failed",
      code: "handler_failed",
    });
  });

  it("degrades to model-only discovery when a2a is not installed", async () => {
    const shell = createEditorTestShell();
    await seedPost(shell, { id: "hello-world", body: "Text" });
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const agents = await findRoute(plugin, "/studio/api/agents").handler(
      apiRequest("/studio/api/agents?type=post&id=hello-world", { cookie }),
    );
    expect(await agents.json()).toEqual({ agents: [] });

    const ask = await findRoute(
      plugin,
      "/studio/api/ask-agent",
      "POST",
    ).handler(
      apiRequest("/studio/api/ask-agent", {
        cookie,
        method: "POST",
        body: {
          entityType: "post",
          id: "hello-world",
          agent: "docs.example",
          instruction: "Review",
          selection: "Text",
        },
      }),
    );
    expect(ask.status).toBe(503);
    expect(await ask.json()).toEqual({ error: "Agent asking is unavailable" });
  });

  it("rejects empty and oversized assist selections", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);
    const route = findRoute(plugin, "/studio/api/assist", "POST");

    for (const selection of ["", "x".repeat(8_001)]) {
      const response = await route.handler(
        apiRequest("/studio/api/assist", {
          cookie,
          method: "POST",
          body: {
            entityType: "post",
            instruction: "tighten",
            selection,
            body: selection,
            frontmatter: { title: "Hello World" },
          },
        }),
      );
      expect(response.status).toBe(400);
    }
  });
});
