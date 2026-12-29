import { describe, expect, it } from "bun:test";
import { StudioRequests } from "./api-request";
import { editorWrite } from "./api-save";

describe("editor receipts", () => {
  const input = { entityType: "note", id: "one", body: "New words" };
  it.each([
    "confirmed",
    "other token",
    "other entry",
    "other type",
    "unavailable",
  ])("checks a lost receipt once: %s", async (scenario) => {
    const calls: string[] = [];
    let token: string | null = null;
    const requests = new StudioRequests({
      basePath: "/studio",
      fetch: async (url, init): Promise<Response> => {
        const headers = new Headers(init?.headers);
        calls.push(`${init?.method ?? "GET"} ${String(url)}`);
        expect(headers.get("X-Studio-Principal")).toBe("alex");
        if (init?.method === "PUT") {
          token = headers.get("X-Studio-Save");
          throw new TypeError("Disconnected");
        }
        expect(headers.get("X-Studio-Save")).toBe(token);
        if (scenario === "unavailable")
          return new Response(null, { status: 404 });
        return Response.json({
          entityType: scenario === "other type" ? "post" : "note",
          entityId: scenario === "other entry" ? "two" : "one",
          token: scenario === "other token" ? crypto.randomUUID() : token,
          jobId: "done",
        });
      },
    });
    const result = editorWrite(requests, "alex", input);
    if (scenario === "confirmed")
      expect(await result).toMatchObject({ entityId: "one", jobId: "done" });
    else await expect(result).rejects.toThrow();
    expect(calls).toEqual([
      "PUT /studio/api/entities",
      "GET /studio/api/entities?receipt=1",
    ]);
  });
  it("does not reinterpret an authoritative conflict", async () => {
    let calls = 0;
    const requests = new StudioRequests({
      basePath: "/studio",
      fetch: async (): Promise<Response> => {
        calls++;
        return Response.json({ error: "Changed" }, { status: 409 });
      },
    });
    await expect(editorWrite(requests, "alex", input)).rejects.toMatchObject({
      status: 409,
    });
    expect(calls).toBe(1);
  });
});
