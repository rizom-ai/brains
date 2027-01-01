import { describe, expect, it, beforeEach, mock } from "bun:test";
import { expectDefined } from "@brains/utils/expect-defined";
import type { IConversationService } from "@brains/conversation-service";
import { AgentFixture, createUploadAttachmentResolver } from "./agent-fixture";

describe("AgentService", () => {
  let fixture: AgentFixture;
  beforeEach(() => {
    fixture = new AgentFixture();
  });
  describe("chat", () => {
    it("adds native file attachments to the current model turn without mutating stored user text", async () => {
      const service = fixture.create();
      const imageBytes = new Uint8Array([137, 80, 78, 71]);

      await service.chat("Describe this image", "test-conversation", {
        attachments: [
          {
            kind: "file",
            filename: "robot.png",
            mediaType: "image/png",
            data: imageBytes,
            sizeBytes: imageBytes.byteLength,
            source: { kind: "upload", id: "upload-123" },
          },
        ],
      });

      const callArgs = expectDefined(
        fixture.generate.mock.calls[0]?.[0],
        "generate() call args",
      );
      const messages = callArgs.messages;
      expect(messages.at(-1)).toEqual({
        role: "user",
        content: [
          {
            type: "text",
            text: expect.stringContaining(
              '- robot.png; upload id: "upload-123"; mediaType: image/png',
            ),
          },
          {
            type: "file",
            data: imageBytes,
            mediaType: "image/png",
            filename: "robot.png",
          },
        ],
      });
      expect(fixture.conversations.addMessage).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          role: "user",
          content: "Describe this image",
          metadata: expect.objectContaining({
            attachments: [
              {
                kind: "file",
                filename: "robot.png",
                mediaType: "image/png",
                sizeBytes: imageBytes.byteLength,
                source: { kind: "upload", id: "upload-123" },
              },
            ],
          }),
        }),
      );
    });

    it("hydrates prior upload refs into native file attachments after the upload-intent card", async () => {
      fixture.conversations.getMessages = mock(() =>
        Promise.resolve([
          {
            id: "msg-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "robot.png",
                  mediaType: "image/png",
                  sizeBytes: 4,
                  source: { kind: "upload", id: "upload-123" },
                },
              ],
            }),
          },
          {
            id: "msg-upload-intent",
            conversationId: "test-conversation",
            role: "assistant",
            content: "I got `robot.png`. What would you like me to do with it?",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              cards: [
                {
                  kind: "actions",
                  id: "actions:upload-intent",
                  title: "Try next",
                  actions: [],
                },
              ],
            }),
          },
        ]),
      );
      const imageBytes = new Uint8Array([137, 80, 78, 71]);
      const uploadAttachmentResolver = mock(async () => ({
        kind: "file" as const,
        filename: "robot.png",
        mediaType: "image/png",
        data: imageBytes,
        sizeBytes: imageBytes.byteLength,
        source: { kind: "upload", id: "upload-123" },
      }));
      const service = fixture.create({ uploadAttachmentResolver });

      await service.chat("describe the latest image", "test-conversation");

      expect(uploadAttachmentResolver).toHaveBeenCalledWith({
        kind: "upload",
        id: "upload-123",
      });
      const callArgs = expectDefined(
        fixture.generate.mock.calls[0]?.[0],
        "generate() call args",
      );
      const messages = callArgs.messages;
      expect(messages.at(-1)).toEqual({
        role: "user",
        content: [
          {
            type: "text",
            text: expect.stringContaining(
              '- robot.png; upload id: "upload-123"; mediaType: image/png',
            ),
          },
          {
            type: "file",
            data: imageBytes,
            mediaType: "image/png",
            filename: "robot.png",
          },
        ],
      });
      expect(fixture.conversations.addMessage).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          conversationId: "test-conversation",
          role: "user",
          content: "describe the latest image",
          metadata: expect.objectContaining({
            attachments: [
              {
                kind: "file",
                filename: "robot.png",
                mediaType: "image/png",
                sizeBytes: imageBytes.byteLength,
                source: { kind: "upload", id: "upload-123" },
              },
            ],
          }),
        }),
      );
    });

    it("hydrates a prior PDF upload even when a prior assistant response can be saved", async () => {
      fixture.conversations.getMessages = mock(() =>
        Promise.resolve([
          {
            id: "msg-image-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "flirty-robot.png",
                  mediaType: "image/png",
                  sizeBytes: 4,
                  source: { kind: "upload", id: "upload-image" },
                },
              ],
            }),
          },
          {
            id: "msg-image-intent",
            conversationId: "test-conversation",
            role: "assistant",
            content:
              "I got `flirty-robot.png`. What would you like me to do with it?",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              cards: [{ kind: "actions", id: "actions:upload-intent" }],
            }),
          },
          {
            id: "msg-image-description",
            conversationId: "test-conversation",
            role: "assistant",
            content: "It is a retro-futuristic robot illustration.",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({ userPermissionLevel: "public" }),
          },
          {
            id: "msg-pdf-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "distributed-systems-primer.pdf",
                  mediaType: "application/pdf",
                  sizeBytes: 4,
                  source: { kind: "upload", id: "upload-pdf" },
                },
              ],
            }),
          },
          {
            id: "msg-pdf-intent",
            conversationId: "test-conversation",
            role: "assistant",
            content:
              "I got `distributed-systems-primer.pdf`. What would you like me to do with it?",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              cards: [{ kind: "actions", id: "actions:upload-intent" }],
            }),
          },
        ]),
      );
      const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
      const uploadAttachmentResolver = mock(async (source) => {
        if (source.id !== "upload-pdf") return null;
        return {
          kind: "file" as const,
          filename: "distributed-systems-primer.pdf",
          mediaType: "application/pdf",
          data: pdfBytes,
          sizeBytes: pdfBytes.byteLength,
          source,
        };
      });
      const service = fixture.create({ uploadAttachmentResolver });

      await service.chat("Summarize the uploaded PDF.", "test-conversation");

      expect(uploadAttachmentResolver).toHaveBeenCalledWith({
        kind: "upload",
        id: "upload-pdf",
      });
      const callArgs = expectDefined(
        fixture.generate.mock.calls[0]?.[0],
        "generate() call args",
      );
      const lastMessage = expectDefined(
        callArgs.messages.at(-1),
        "last message",
      );
      expect(lastMessage).toEqual({
        role: "user",
        content: [
          {
            type: "text",
            text: expect.stringContaining(
              '- distributed-systems-primer.pdf; upload id: "upload-pdf"; mediaType: application/pdf',
            ),
          },
          {
            type: "file",
            data: pdfBytes,
            mediaType: "application/pdf",
            filename: "distributed-systems-primer.pdf",
          },
        ],
      });
      expect(JSON.stringify(lastMessage)).toContain("prior-response");
    });

    it("keeps multiple pending prior upload refs model-visible without hydrating bytes", async () => {
      fixture.conversations.getMessages = mock(() =>
        Promise.resolve([
          {
            id: "msg-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "alpha.pdf",
                  mediaType: "application/pdf",
                  source: { kind: "upload", id: "upload-alpha" },
                },
                {
                  kind: "file",
                  filename: "beta.png",
                  mediaType: "image/png",
                  source: { kind: "upload", id: "upload-beta" },
                },
              ],
            }),
          },
          {
            id: "msg-upload-intent",
            conversationId: "test-conversation",
            role: "assistant",
            content:
              "I got `alpha.pdf`, `beta.png`. What would you like me to do with these files?",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              cards: [
                {
                  kind: "actions",
                  id: "actions:upload-intent",
                  title: "Try next",
                  actions: [],
                },
              ],
            }),
          },
        ]),
      );
      const uploadAttachmentResolver = createUploadAttachmentResolver({
        "upload-alpha": {
          filename: "alpha.pdf",
          mediaType: "application/pdf",
        },
        "upload-beta": {
          filename: "beta.png",
          mediaType: "image/png",
        },
      });
      const service = fixture.create({ uploadAttachmentResolver });

      await service.chat(
        "Can you generate a preview of the carousel for deck 'distributed-systems-primer'? Use the deck, not the uploaded files.",
        "test-conversation",
      );

      expect(uploadAttachmentResolver).toHaveBeenCalledTimes(2);
      const callArgs = expectDefined(
        fixture.generate.mock.calls[0]?.[0],
        "generate() call args",
      );
      const lastMessage = expectDefined(
        callArgs.messages.at(-1),
        "last message",
      );
      expect(lastMessage.content).toContain("Available upload refs");
      expect(lastMessage.content).toContain("upload-alpha");
      expect(lastMessage.content).toContain("upload-beta");
      expect(Array.isArray(lastMessage.content)).toBe(false);
      expect(fixture.conversations.addMessage).toHaveBeenNthCalledWith(
        1,
        expect.not.objectContaining({
          metadata: expect.objectContaining({
            attachments: expect.any(Array),
          }),
        }),
      );
    });

    it("hides stale prior upload refs when runtime upload content is unavailable", async () => {
      fixture.conversations.getMessages = mock(() =>
        Promise.resolve([
          {
            id: "msg-stale-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "missing.pdf",
                  mediaType: "application/pdf",
                  source: { kind: "upload", id: "upload-missing" },
                },
              ],
            }),
          },
        ]),
      );
      const uploadAttachmentResolver = createUploadAttachmentResolver({});
      const service = fixture.create({ uploadAttachmentResolver });

      await service.chat("save it as a document", "test-conversation");

      const callArgs = expectDefined(
        fixture.generate.mock.calls[0]?.[0],
        "generate() call args",
      );
      expect(callArgs.options.enableCreateUpload).toBeUndefined();
      const lastMessage = expectDefined(
        callArgs.messages.at(-1),
        "last message",
      );
      expect(lastMessage.content).not.toContain("Available upload refs");
      expect(lastMessage.content).not.toContain("upload-missing");
    });

    it("passes recent upload refs as candidates without service-level clarification", async () => {
      fixture.conversations.getMessages = mock(() =>
        Promise.resolve([
          {
            id: "msg-pdf-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "file_76007A31-ADF6-408A-93B4-46BCF8860AE1.pdf",
                  mediaType: "application/pdf",
                  source: { kind: "upload", id: "upload-pdf" },
                },
              ],
            }),
          },
          {
            id: "msg-image-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "IMG_8963.jpeg",
                  mediaType: "image/jpeg",
                  source: { kind: "upload", id: "upload-image" },
                },
              ],
            }),
          },
        ]),
      );
      const uploadAttachmentResolver = createUploadAttachmentResolver({
        "upload-pdf": {
          filename: "file_76007A31-ADF6-408A-93B4-46BCF8860AE1.pdf",
          mediaType: "application/pdf",
        },
        "upload-image": {
          filename: "IMG_8963.jpeg",
          mediaType: "image/jpeg",
        },
      });
      const service = fixture.create({ uploadAttachmentResolver });

      const response = await service.chat(
        "Can you generate a preview of the innovation deck carousel for me?",
        "test-conversation",
      );

      expect(response.text).not.toContain("Which uploaded file should I use?");
      expect(fixture.generate).toHaveBeenCalledTimes(1);
      const callArgs = expectDefined(
        fixture.generate.mock.calls[0]?.[0],
        "generate() call args",
      );
      expect(callArgs.options.enableCreateUpload).toBe(true);
      expect(callArgs.options).not.toHaveProperty(
        "enableCreateSourceAttachment",
      );
      expect(callArgs.options).not.toHaveProperty("disableDocumentGenerate");
      const lastMessage = expectDefined(
        callArgs.messages.at(-1),
        "last message",
      );
      expect(lastMessage.role).toBe("user");
      expect(lastMessage.content).toContain(
        "Can you generate a preview of the innovation deck carousel for me?",
      );
      expect(lastMessage.content).toContain('id: "upload-pdf"');
      expect(lastMessage.content).toContain('id: "upload-image"');
    });

    it("does not derive tool availability from source wording", async () => {
      const service = fixture.create();

      await service.chat(
        "Save the distributed systems deck carousel as a PDF document",
        "test-conversation",
      );

      const callArgs = expectDefined(
        fixture.generate.mock.calls[0]?.[0],
        "generate() call args",
      );
      expect(callArgs.options).not.toHaveProperty(
        "enableCreateSourceAttachment",
      );
      expect(callArgs.options).not.toHaveProperty("disableDocumentGenerate");
    });

    it("lets the agent handle clarification replies instead of rewriting them", async () => {
      fixture.conversations.getMessages = mock(() =>
        Promise.resolve([
          {
            id: "msg-first-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "first-robot.png",
                  mediaType: "image/png",
                  source: { kind: "upload", id: "upload-first" },
                },
              ],
            }),
          },
          {
            id: "msg-second-upload",
            conversationId: "test-conversation",
            role: "user",
            content: "",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({
              userPermissionLevel: "public",
              attachments: [
                {
                  kind: "file",
                  filename: "second-robot.png",
                  mediaType: "image/png",
                  source: { kind: "upload", id: "upload-second" },
                },
              ],
            }),
          },
          {
            id: "msg-request",
            conversationId: "test-conversation",
            role: "user",
            content: "save it as an image",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({ userPermissionLevel: "public" }),
          },
          {
            id: "msg-clarify",
            conversationId: "test-conversation",
            role: "assistant",
            content:
              "Which uploaded file should I use? `first-robot.png`, `second-robot.png`",
            timestamp: new Date().toISOString(),
            metadata: JSON.stringify({ userPermissionLevel: "public" }),
          },
        ]),
      );
      const uploadAttachmentResolver = createUploadAttachmentResolver({
        "upload-first": {
          filename: "first-robot.png",
          mediaType: "image/png",
        },
        "upload-second": {
          filename: "second-robot.png",
          mediaType: "image/png",
        },
      });
      const service = fixture.create({ uploadAttachmentResolver });

      await service.chat("the latest one", "test-conversation");

      const callArgs = expectDefined(
        fixture.generate.mock.calls[0]?.[0],
        "generate() call args",
      );
      const lastMessage = expectDefined(
        callArgs.messages.at(-1),
        "last message",
      );
      expect(lastMessage.role).toBe("user");
      expect(lastMessage.content).toContain("the latest one");
      expect(lastMessage.content).toContain('id: "upload-first"');
      expect(lastMessage.content).toContain('id: "upload-second"');
    });

    it("asks for intent when the user submits only a native file attachment", async () => {
      const service = fixture.create();
      const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);

      const response = await service.chat("", "test-conversation", {
        attachments: [
          {
            kind: "file",
            filename: "brief.pdf",
            mediaType: "application/pdf",
            data: pdfBytes,
            sizeBytes: pdfBytes.byteLength,
            source: { kind: "upload", id: "upload-123" },
          },
        ],
      });

      const expectedCards = [
        {
          kind: "actions" as const,
          id: "actions:upload-intent",
          title: "Try next",
          defaultOpen: true,
          actions: [
            {
              type: "prompt" as const,
              id: "summarize-pdf",
              label: "Summarize PDF",
              prompt: "Summarize the uploaded PDF.",
            },
            {
              type: "prompt" as const,
              id: "save-document",
              label: "Save document",
              prompt: "Save the uploaded PDF as a document.",
            },
          ],
        },
      ];
      expect(response).toEqual({
        text: "I got `brief.pdf`. What would you like me to do with it?",
        toolResults: [],
        cards: expectedCards,
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      });
      expect(fixture.generate).not.toHaveBeenCalled();
      expect(fixture.conversations.addMessage).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          role: "user",
          content: "",
          metadata: expect.objectContaining({
            attachments: [
              {
                kind: "file",
                filename: "brief.pdf",
                mediaType: "application/pdf",
                sizeBytes: pdfBytes.byteLength,
                source: { kind: "upload", id: "upload-123" },
              },
            ],
          }),
        }),
      );
      expect(fixture.conversations.addMessage).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          role: "assistant",
          content: "I got `brief.pdf`. What would you like me to do with it?",
          metadata: expect.objectContaining({ cards: expectedCards }),
        }),
      );
    });

    it("offers image-specific actions for image-only uploads", async () => {
      const service = fixture.create();
      const imageBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

      const response = await service.chat("", "test-conversation", {
        attachments: [
          {
            kind: "file",
            filename: "robot.png",
            mediaType: "image/png",
            data: imageBytes,
            sizeBytes: imageBytes.byteLength,
            source: { kind: "upload", id: "upload-image" },
          },
        ],
      });

      expect(response.cards).toEqual([
        {
          kind: "actions",
          id: "actions:upload-intent",
          title: "Try next",
          defaultOpen: true,
          actions: [
            {
              type: "prompt",
              id: "describe-image",
              label: "Describe image",
              prompt: "Describe the uploaded image.",
            },
            {
              type: "prompt",
              id: "save-image",
              label: "Save image",
              prompt: "Save the uploaded image.",
            },
          ],
        },
      ]);
    });

    it("adds native text attachments to the current model turn without mutating the stored user text", async () => {
      const service = fixture.create();

      await service.chat("Summarize this", "test-conversation", {
        attachments: [
          {
            kind: "text",
            filename: "durable-notes.md",
            mediaType: "text/markdown",
            content: "# Durable Notes",
            sizeBytes: 16,
            source: { kind: "upload", id: "upload-123" },
          },
        ],
      });

      const callArgs = expectDefined(
        fixture.generate.mock.calls[0]?.[0],
        "generate() call args",
      );
      const messages = callArgs.messages;
      expect(messages.at(-1)).toEqual({
        role: "user",
        content: expect.stringContaining(
          '- durable-notes.md; upload id: "upload-123"; mediaType: text/markdown',
        ),
      });
      expect(fixture.conversations.addMessage).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          role: "user",
          content: "Summarize this",
          metadata: expect.objectContaining({
            attachments: [
              {
                kind: "text",
                filename: "durable-notes.md",
                mediaType: "text/markdown",
                sizeBytes: 16,
                source: { kind: "upload", id: "upload-123" },
              },
            ],
          }),
        }),
      );
    });

    it("keeps transient Inbox attachment content out of conversation storage", async () => {
      const persistedMessages: Parameters<
        IConversationService["addMessage"]
      >[0][] = [];
      fixture.conversations.addMessage = async (message): Promise<void> => {
        persistedMessages.push(message);
      };
      const service = fixture.create();
      const sourceText =
        "Original synthetic mailbox body with private-source-marker.";

      await service.chat("Help me assess this", "test-conversation", {
        attachments: [
          {
            kind: "text",
            filename: "inbox-source.txt",
            mediaType: "text/plain",
            content: sourceText,
            sizeBytes: sourceText.length,
          },
        ],
      });

      expect(JSON.stringify(fixture.generate.mock.calls[0]?.[0])).toContain(
        sourceText,
      );
      const persistedUserMessage = persistedMessages[0];
      expect(persistedUserMessage).toEqual(
        expect.objectContaining({
          role: "user",
          content: "Help me assess this",
          metadata: expect.objectContaining({
            attachments: [
              {
                kind: "text",
                filename: "inbox-source.txt",
                mediaType: "text/plain",
                sizeBytes: sourceText.length,
              },
            ],
          }),
        }),
      );
      expect(JSON.stringify(persistedUserMessage)).not.toContain(sourceText);
    });
  });
});
