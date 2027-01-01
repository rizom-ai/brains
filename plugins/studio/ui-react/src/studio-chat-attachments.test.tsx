/** @jsxImportSource react */
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { environmentManager } from "@tanstack/react-query";
import { act } from "react";
import type { ChatCard } from "@brains/contracts/chat";
import { StudioChatDraftStore } from "./studio-chat-drafts";
import { untilShown } from "../../test/fixtures/settled";
import {
  type StudioChatFixture,
  createStudioChatFixture,
  click,
} from "./studio-chat-fixture";

let fixture: StudioChatFixture;
beforeEach(() => {
  fixture = createStudioChatFixture();
});
afterEach(() => fixture.close());

describe("Studio Chat message attachments", () => {
  const waitForAttachmentStatus = (label: string): Promise<void> =>
    untilShown(
      () =>
        document.querySelector('.studio-chat-card [role="status"]')
          ?.textContent === label,
      `the attachment status to become ${label}`,
    );

  const image: Extract<ChatCard, { kind: "attachment" }> = {
    kind: "attachment",
    id: "image-card",
    title: "Generated landscape",
    attachment: { mediaType: "image/png", url: "/images/landscape.png" },
  };

  for (const previewUrl of [undefined, "/images/preview.png"]) {
    it(`renders a ready image using ${previewUrl ? "its preview URL" : "the main URL fallback"}`, async () => {
      fixture.serveCard({
        ...image,
        attachment: {
          ...image.attachment,
          ...(previewUrl ? { previewUrl } : {}),
        },
      });
      await fixture.mountChat(new StudioChatDraftStore());
      expect(
        document.querySelector(".studio-chat-card img")?.getAttribute("src"),
      ).toBe(previewUrl ?? image.attachment.url);
      const links = [
        ...document.querySelectorAll<HTMLAnchorElement>(".studio-chat-card a"),
      ];
      expect(
        links.find((link) => link.textContent === "Open")?.getAttribute("href"),
      ).toBe(image.attachment.url);
      expect(
        links
          .find((link) => link.textContent === "Download")
          ?.getAttribute("href"),
      ).toBe(image.attachment.url);
    });
  }

  it("enlarges an image on demand and restores focus when closed", async () => {
    fixture.serveCard(image);
    await fixture.mountChat(new StudioChatDraftStore());
    const trigger = document.querySelector(
      '[aria-label="Enlarge Generated landscape"]',
    );
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    click(trigger, "Image preview");
    await fixture.settle();
    expect(
      document.querySelector('[role="dialog"] img')?.getAttribute("src"),
    ).toBe(image.attachment.url);
    expect(
      document.querySelector('[role="dialog"] a')?.getAttribute("download"),
    ).not.toBeNull();
    click(
      document.querySelector('[role="dialog"] [data-slot="dialog-close"]'),
      "Close preview",
    );
    await fixture.settle();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  for (const [choice, approved, forPlaybook] of [
    ["Cancel", false, false],
    ["Save only", true, false],
    ["Save for “Meeting handoff”", true, true],
  ] as const) {
    it(`submits one decision for a restored guide approval: ${choice}`, async () => {
      const transport = fixture.chatFetch;
      const requests: string[] = [];
      fixture.chatFetch = async (input, init): Promise<Response> => {
        if (String(input).startsWith("/api/chat/messages?id="))
          return Response.json({
            messages: [
              {
                id: "turn-1",
                role: "assistant",
                content: "Confirmation required.",
                cards: [
                  {
                    kind: "tool-approval",
                    id: "approval:choice",
                    toolName: "system_create",
                    summary: "Save meeting minutes?",
                    state: "approval-requested",
                    playbookLabel: "Save for “Meeting handoff”",
                  },
                ],
              },
            ],
          });
        if (String(input) === "/api/chat" && init?.method === "POST") {
          requests.push(String(init.body));
          return new Response('data: {"type":"finish"}\n\n', {
            headers: { "Content-Type": "text/event-stream" },
          });
        }
        return transport(input, init);
      };
      await fixture.mountChat(new StudioChatDraftStore());
      const decisions = [
        ...document.querySelectorAll(".studio-chat-approval-actions button"),
      ];
      expect(decisions.map((item) => item.textContent)).toEqual([
        "Cancel",
        "Ask for changes",
        "Save for “Meeting handoff”",
        "Save only",
      ]);
      expect(
        decisions
          .filter((item) => item.hasAttribute("data-primary"))
          .map((item) => item.textContent),
      ).toEqual(["Save only"]);
      click(
        decisions.find((item) => item.textContent === choice),
        choice,
      );
      await fixture.settle();
      expect(requests).toHaveLength(1);
      expect(requests[0]).toContain(`"approved":${String(approved)}`);
      expect(requests[0]?.includes('"forPlaybook":true')).toBe(forPlaybook);
      expect(requests[0]).not.toContain("playbookStep");
    });
  }

  for (const [state, label] of [
    ["output-denied", "Declined"],
    ["output-available", "Completed"],
    ["output-error", "Action failed"],
  ] as const) {
    it(`retires only the earlier request on a restored ${state} receipt`, async () => {
      const request = {
        kind: "tool-approval",
        id: "approval:call-1",
        toolName: "system_create",
        summary: "Create note?",
        state: "approval-requested",
      } as const;
      const cards: ChatCard[] = [
        { ...request, preview: "First proposal" },
        { ...request, toolName: "system_update", summary: "Edit note?" },
        { ...request, state },
        { ...request, preview: "Second proposal" },
      ];
      const transport = fixture.chatFetch;
      fixture.chatFetch = async (input, init): Promise<Response> =>
        String(input).startsWith("/api/chat/messages?id=")
          ? Response.json({
              messages: cards.map((card, index) => ({
                id: `turn-${index}`,
                role: "assistant",
                content: `Turn ${index}`,
                cards: [card],
              })),
            })
          : transport(input, init);
      await fixture.mountChat(new StudioChatDraftStore());
      const turns = document.querySelectorAll(".studio-chat-turn");
      expect(turns).toHaveLength(4);
      expect(turns[0]?.textContent).toContain("First proposal");
      expect(turns[0]?.textContent).not.toContain("Approval required");
      expect(turns[0]?.querySelector("button")).toBeNull();
      expect(turns[1]?.textContent).toContain("Approval required");
      expect(turns[2]?.textContent).toContain(label);
      const jump = document.querySelector(".studio-chat-review-jump");
      expect(jump?.textContent).toContain("2 pending approvals");
      click(jump, "Review first pending approval");
      expect(document.activeElement).toBe(
        turns.item(1).querySelector(".studio-chat-approval"),
      );
      click(jump, "Review next pending approval");
      expect(document.activeElement).toBe(
        turns.item(3).querySelector(".studio-chat-approval"),
      );
      expect(turns[3]?.textContent).toContain("Second proposal");
      expect(turns[3]?.textContent).toContain("Approval required");
    });
  }

  for (const [state, label] of [
    ["approval-requested", "Approval required"],
    ["approval-responded", "Decision received"],
    ["output-available", "Completed"],
    ["output-denied", "Declined"],
    ["output-error", "Action failed"],
  ] as const) {
    it(`retains the server-owned ${state} receipt and complete action details`, async () => {
      const preview =
        "Exact proposed change\n" + "detail ".repeat(10_000) + "END OF PREVIEW";
      fixture.serveCard({
        kind: "tool-approval",
        id: "approval-card",
        toolName: "update_entity",
        summary: "Update the project note",
        state,
        preview,
        input: { revision: "revision-17" },
        ...(state === "output-error"
          ? { error: "Revision conflict — inspect the current record." }
          : {}),
        ...(state === "output-available"
          ? { output: { revision: "revision-18" } }
          : {}),
      });
      await fixture.mountChat(new StudioChatDraftStore());
      const card = document.querySelector(".studio-chat-card");
      expect(card?.textContent).toContain(label);
      expect(card?.textContent).toContain(preview);
      expect(card?.textContent).toContain("revision-17");
      if (state === "output-error") {
        expect(card?.textContent).toContain("Revision conflict");
        expect(card?.querySelector("button")).toBeNull();
      }
      if (state === "output-available")
        expect(card?.textContent).toContain("revision-18");
    });
  }

  it("polls generation, displays the image only on completion, and stops polling", async () => {
    environmentManager.setIsServer(() => false);
    let calls = 0;
    fixture.serveCard({ ...image, jobId: "job-image" }, () =>
      Response.json({
        id: "job-image",
        status: ++calls === 1 ? "processing" : "completed",
      }),
    );
    await fixture.mountChat(new StudioChatDraftStore());
    await waitForAttachmentStatus("generating");
    expect(document.querySelector(".studio-chat-card img")).toBeNull();
    expect(document.querySelector(".studio-chat-card a")).toBeNull();
    await untilShown(
      () => document.querySelector(".studio-chat-card img") !== null,
      "the generated image",
      5000,
    );
    expect(calls).toBe(2);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2200));
    });
    expect(calls).toBe(2);
  }, 10000);

  for (const status of ["failed"]) {
    it(`does not present ${status} generation as a ready image`, async () => {
      fixture.serveCard({ ...image, jobId: "job-image" }, () =>
        Response.json({ id: "job-image", status }),
      );
      await fixture.mountChat(new StudioChatDraftStore());
      await waitForAttachmentStatus(status);
      expect(document.querySelector(".studio-chat-card img")).toBeNull();
      expect(document.querySelector(".studio-chat-card a")).toBeNull();
    });
  }

  it("keeps durable images accessible when their job record is no longer available", async () => {
    fixture.serveCard(
      { ...image, jobId: "job-image" },
      () => new Response("Job not found", { status: 404 }),
    );
    await fixture.mountChat(new StudioChatDraftStore());
    await waitForAttachmentStatus("status unknown");
    expect(
      document.querySelector(".studio-chat-card img")?.getAttribute("src"),
    ).toBe(image.attachment.url);
    expect(document.querySelector(".studio-chat-card")?.textContent).toContain(
      "status unknown",
    );
  });

  it("retries only the status read after a lookup failure", async () => {
    let reads = 0;
    fixture.serveCard({ ...image, jobId: "job-image" }, () =>
      ++reads === 1
        ? new Response("Unavailable", { status: 503 })
        : Response.json({ id: "job-image", status: "completed" }),
    );
    await fixture.mountChat(new StudioChatDraftStore());
    expect(document.querySelector(".studio-chat-card img")).toBeNull();
    await waitForAttachmentStatus("Status unavailable");
    click(
      [...document.querySelectorAll(".studio-chat-card button")].find(
        (button) => button.textContent === "Check status",
      ),
      "Check status",
    );
    await waitForAttachmentStatus("ready");
    expect(reads).toBe(2);
    expect(document.querySelector(".studio-chat-card img")).not.toBeNull();
  });

  it("does not poll after an expired session or expose a stale attachment", async () => {
    environmentManager.setIsServer(() => false);
    let calls = 0;
    fixture.serveCard({ ...image, jobId: "job-image" }, () =>
      ++calls === 1
        ? Response.json({ id: "job-image", status: "processing" })
        : new Response("Sign in", { status: 401 }),
    );
    await fixture.mountChat(new StudioChatDraftStore());
    await waitForAttachmentStatus("generating");
    await act(async () => {
      await fixture.queryClient.refetchQueries({
        queryKey: ["studio", "chat", "attachment-job"],
      });
    });
    await waitForAttachmentStatus("Status unavailable");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2200));
    });
    expect(calls).toBe(2);
    expect(document.querySelector(".studio-chat-card img")).toBeNull();
    expect(document.querySelectorAll(".studio-chat-card button")).toHaveLength(
      1,
    );
  });

  it("does not reuse a completed task result when the signed-in account changes", async () => {
    const host = document.createElement("div");
    host.setAttribute("data-studio-root", "");
    host.setAttribute("data-studio-principal-id", "one");
    document.body.append(host);
    fixture.serveCard({ ...image, jobId: "job-image" });
    const store = new StudioChatDraftStore();
    await fixture.mountChat(store);
    await waitForAttachmentStatus("ready");
    const transport = fixture.chatFetch;
    fixture.chatFetch = async (input, init): Promise<Response> =>
      String(input).includes("/jobs/status")
        ? new Response("Forbidden", { status: 403 })
        : transport(input, init);
    host.setAttribute("data-studio-principal-id", "two");
    await fixture.mountChat(store);
    await waitForAttachmentStatus("Status unavailable");
    expect(document.querySelector(".studio-chat-card img")).toBeNull();
    expect(
      fixture.queryClient.getQueryData([
        "studio",
        "chat",
        "attachment-job",
        "one",
        "/api/chat/jobs/status",
        "job-image",
      ]),
    ).toMatchObject({ status: "completed" });
  });

  for (const url of [
    "/api/chat/attachments/video?id=launch",
    "https://example.org/external.mp4",
  ])
    it(`only embeds an authorized video route: ${url}`, async () => {
      fixture.serveCard({
        ...image,
        attachment: { mediaType: "video/mp4", url },
      });
      await fixture.mountChat(new StudioChatDraftStore());
      const video = document.querySelector(".studio-chat-card video");
      if (url.startsWith("/")) {
        expect(video?.getAttribute("src")).toBe(url);
        expect(video?.getAttribute("preload")).toBe("none");
        await act(async () => video?.dispatchEvent(new Event("error")));
        expect(document.body.textContent).toContain(
          "Video preview unavailable",
        );
      }
      expect(document.querySelector(".studio-chat-card video")).toBeNull();
      expect(
        document.querySelector(".studio-chat-card a")?.getAttribute("href"),
      ).toBe(url);
    });

  it("keeps non-image attachments downloadable without an image element", async () => {
    fixture.serveCard({
      ...image,
      attachment: {
        mediaType: "application/pdf",
        url: "/files/report.pdf",
        downloadUrl: "/files/report/download",
      },
    });
    await fixture.mountChat(new StudioChatDraftStore());
    expect(document.querySelector(".studio-chat-card img")).toBeNull();
    expect(
      [...document.querySelectorAll(".studio-chat-card a")]
        .find((link) => link.textContent === "Download")
        ?.getAttribute("href"),
    ).toBe("/files/report/download");
  });

  it("preserves file links when an image preview fails to load", async () => {
    fixture.serveCard(image);
    await fixture.mountChat(new StudioChatDraftStore());
    const preview = document.querySelector(".studio-chat-card img");
    expect(preview).not.toBeNull();
    await act(async () => preview?.dispatchEvent(new Event("error")));
    expect(document.querySelector(".studio-chat-card")?.textContent).toContain(
      "Image preview unavailable",
    );
    expect(
      document.querySelector(".studio-chat-card a")?.getAttribute("href"),
    ).toBe(image.attachment.url);
  });
});
