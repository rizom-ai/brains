import { describe, expect, it, mock } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ApiError,
  StudioApi,
  audienceAcknowledgement,
  audienceField,
} from "./api";
import { studioApiPath } from "./api-request";
import { z } from "@brains/utils/zod";

describe("grouping usage transport", () => {
  it("preserves exact values and cancellation under a custom mount", async () => {
    const values = [
      " Acme ",
      "a,b",
      "Client\u0000name",
      "\ufeffClient",
      "%+&",
      "",
    ];
    const expected = {
      entries: 2,
      values: values.map((value): { value: string; count: number } => ({
        value,
        count: 1,
      })),
    };
    const controller = new AbortController();
    const api = new StudioApi({
      basePath: "/operator/content/",
      fetch: async (input, init): Promise<Response> => {
        const url = new URL(String(input), "https://studio.test");
        expect(url.pathname).toBe("/operator/content/api/groups/usage");
        expect(url.searchParams.get("grouping")).toBe("clients");
        expect(url.searchParams.getAll("value")).toEqual(values);
        expect(init?.signal).toBe(controller.signal);
        return Response.json(expected);
      },
    });
    expect(
      await api.fetchGroupingUsage("clients", values, controller.signal),
    ).toEqual(expected);
  });
  it("refuses an oversized batch or a cancelled request before transport", async () => {
    const fetch = mock(async (): Promise<Response> =>
      Response.json({ entries: 0, values: [] }),
    );
    const api = new StudioApi({ basePath: "/studio", fetch });
    const controller = new AbortController();
    const oversized = await api
      .fetchGroupingUsage(
        "clients",
        Array.from({ length: 101 }, (): string => "Acme"),
        controller.signal,
      )
      .catch((error: unknown): unknown => error);
    expect(oversized).toBeInstanceOf(z.ZodError);
    controller.abort(new Error("Usage cancelled"));
    const cancelled = await api
      .fetchGroupingUsage("clients", [], controller.signal)
      .catch((error: unknown): unknown => error);
    expect(cancelled).toBe(controller.signal.reason);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("retains the readiness error and retry delay rather than inventing zero usage", async () => {
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (): Promise<Response> =>
        Response.json(
          {
            code: "groupings_initializing",
            error: "Collections are initializing",
          },
          { status: 503, headers: { "Retry-After": "1" } },
        ),
    });
    const error = await api
      .fetchGroupingUsage("clients", [], new AbortController().signal)
      .catch((cause: unknown): unknown => cause);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 503,
      code: "groupings_initializing",
      retryAfterMs: 1000,
    });
  });
});

describe("studioApiPath", () => {
  it("derives API requests from the configured Studio route", () => {
    expect(studioApiPath("workspace?id=publishing", "/studio")).toBe(
      "/studio/api/workspace?id=publishing",
    );
    expect(studioApiPath("entities?type=post", "/operator/content/")).toBe(
      "/operator/content/api/entities?type=post",
    );
  });

  it("retains the default Studio route", () => {
    expect(studioApiPath("types", "/studio")).toBe("/studio/api/types");
  });
});

describe("collection members transport", () => {
  it("asks for one collection's page by type, id and offset", async () => {
    const { signal } = new AbortController();
    const page = {
      count: 1,
      label: "1 post",
      total: 1,
      entities: [
        {
          id: "harbor",
          entityType: "post",
          frontmatter: { title: "Harbor" },
          displayTitle: "Harbor",
          updated: "2026-11-02T00:00:00.000Z",
        },
      ],
    };
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (input, init): Promise<Response> => {
        const url = new URL(String(input), "https://studio.test");
        expect(url.pathname).toBe("/studio/api/collection-members");
        expect(url.searchParams.get("type")).toBe("series");
        expect(url.searchParams.get("id")).toBe("cities/old town");
        expect(url.searchParams.get("offset")).toBe("50");
        expect(url.searchParams.get("limit")).toBe("50");
        expect(init?.signal).toBe(signal);
        return Response.json(page);
      },
    });
    expect(
      await api.fetchCollectionMembers("series", "cities/old town", 50, signal),
    ).toEqual(page);
  });
});

describe("related entries transport", () => {
  it("keeps a link lookup out of the URL and does not search an empty label", async () => {
    const calls: string[] = [];
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (input, init): Promise<Response> => {
        calls.push(String(input));
        expect(init?.method).toBe("POST");
        expect(init?.body).toBe(JSON.stringify({ link: "the commons" }));
        return Response.json({ groups: [] });
      },
    });
    await api.fetchLinkEntries(" ");
    await api.fetchLinkEntries(" the commons ");
    expect(calls).toEqual(["/studio/api/related-entries"]);
  });

  it("posts the query as JSON so the same-origin check accepts it", async () => {
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (input, init): Promise<Response> => {
        expect(String(input)).toBe("/studio/api/related-entries");
        expect(new Headers(init?.headers).get("content-type")).toBe(
          "application/json",
        );
        expect(init?.body).toBe(JSON.stringify({ query: "commons" }));
        return Response.json({ groups: [] });
      },
    });
    expect(await api.fetchRelatedEntries("commons")).toEqual({ groups: [] });
  });
});

describe("JSON writes", () => {
  it("send every JSON body with the JSON content type the same-origin check requires", async () => {
    const sent: Array<{ method: string; type: string | null; body: unknown }> =
      [];
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (_input, init): Promise<Response> => {
        if (init?.body !== undefined)
          sent.push({
            method: init.method ?? "GET",
            type: new Headers(init.headers).get("content-type"),
            body: init.body,
          });
        return Response.json({});
      },
    });
    const signal = new AbortController().signal;
    const entry = { entityType: "note", id: "a" };
    const hash = "0".repeat(64);
    const writes: Array<() => Promise<unknown>> = [
      (): Promise<unknown> => api.runWorkspaceAction("w", { kind: "x" }),
      (): Promise<unknown> =>
        api.media.saveImageDetails({
          id: "a",
          title: "t",
          alt: "",
          baseVersion: hash,
        }),
      (): Promise<unknown> =>
        api.media.saveDocumentDetails({
          id: "a",
          title: "t",
          description: "",
          baseVersion: hash,
        }),
      (): Promise<unknown> => api.resolveConflict("c", "apply"),
      (): Promise<unknown> =>
        api.sharing.manageRecordSharing({
          ...entry,
          contentHash: hash,
          action: "prepare",
        }),
      (): Promise<unknown> =>
        api.sharing.sharedChat({ action: "history" }, signal),
      (): Promise<unknown> =>
        api.sharing.searchSharedRecords(
          { query: "q", mode: "keyword" },
          signal,
        ),
      (): Promise<unknown> => api.updateEntity({ ...entry, frontmatter: {} }),
      (): Promise<unknown> =>
        api.saveTranslation({
          ...entry,
          language: "nl",
          texts: {},
          baseContentHash: null,
        }),
      (): Promise<unknown> =>
        api.readFormFile({
          file: { name: "f.txt", text: "x" },
          table: { noun: "points", cell: "points", columns: [], rows: [] },
        }),
      (): Promise<unknown> => api.tryForm({ form: {}, answers: {} }),
      (): Promise<unknown> =>
        api.previewDestination({
          entityType: "note",
          idPath: ["a"],
          frontmatter: {},
        }),
      (): Promise<unknown> =>
        api.createEntity({ entityType: "note", frontmatter: {} }),
      (): Promise<unknown> =>
        api.requestFieldAssist({
          ...entry,
          variant: "summarize",
          targetField: "summary",
        }),
      (): Promise<unknown> =>
        api.requestAgentAnswer({
          ...entry,
          agent: "peer",
          instruction: "i",
          selection: "s",
        }),
      (): Promise<unknown> => api.fetchRelatedEntries("commons"),
      (): Promise<unknown> => api.refine({ entityType: "note", ids: ["a"] }),
      (): Promise<unknown> => api.deleteEntity("note", "a", "hash-a"),
    ];
    // Responses are not what each schema expects; only the requests matter.
    await Promise.all(writes.map((write) => write().catch(() => undefined)));
    expect(sent).toHaveLength(writes.length);
    for (const request of sent) {
      expect(request.type).toBe("application/json");
      expect(typeof request.body).toBe("string");
    }
    expect(new Set(sent.map(({ method }) => method))).toEqual(
      new Set(["POST", "PUT", "DELETE"]),
    );
  });

  it("hand back the response of a JSON write the caller reads itself", async () => {
    let target = "";
    let seen: RequestInit | undefined;
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (input, init): Promise<Response> => {
        target = String(input);
        seen = init;
        return Response.json({ error: "stale" }, { status: 409 });
      },
    });
    const signal = new AbortController().signal;
    const response = await api.postJson(
      "/api/owner/models",
      { action: "catalog" },
      {
        mode: "same-origin",
        redirect: "error",
        cache: "no-store",
        credentials: "same-origin",
        signal,
      },
    );
    expect(response.status).toBe(409);
    expect(target).toBe("/api/owner/models");
    expect(seen?.method).toBe("POST");
    expect(new Headers(seen?.headers).get("content-type")).toBe(
      "application/json",
    );
    expect(seen?.body).toBe('{"action":"catalog"}');
    expect(seen?.mode).toBe("same-origin");
    expect(seen?.redirect).toBe("error");
    expect(seen?.cache).toBe("no-store");
    expect(seen?.credentials).toBe("same-origin");
    expect(seen?.signal).toBe(signal);
  });

  it("are built only by the client, never by hand elsewhere", () => {
    const sources = readdirSync(import.meta.dir, {
      recursive: true,
      encoding: "utf8",
    }).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
    const handBuilt = sources.filter(
      (file) =>
        file !== "api-request.ts" &&
        /Content-Type/i.test(readFileSync(join(import.meta.dir, file), "utf8")),
    );
    expect(sources).toContain("api-request.ts");
    expect(handBuilt).toEqual([]);
  });
});

describe("audience review", () => {
  it("repeats only the acknowledgement of a save refused over additional readers", () => {
    const refused = new ApiError(409, "Review", [], {
      code: "sharing-audience",
      acknowledgement: "ack-1",
    });
    expect(audienceAcknowledgement(refused)).toBe("ack-1");
    expect(
      audienceAcknowledgement(
        new ApiError(409, "Conflict", [], { acknowledgement: "ack-1" }),
      ),
    ).toBeUndefined();
    expect(audienceAcknowledgement(new Error("down"))).toBeUndefined();
  });

  it("sends the reviewed acknowledgement over the loaded audience, and none when neither exists", () => {
    expect(audienceField("ack-1", "loaded")).toEqual({ audience: "ack-1" });
    expect(audienceField(undefined, "loaded")).toEqual({ audience: "loaded" });
    expect(audienceField(undefined, undefined)).toEqual({});
    // Agreed that it leaves the site, beside the audience it was opened with.
    expect(audienceField("kept-here", "loaded")).toEqual({
      audience: "loaded",
      keepHere: true,
    });
  });
});
