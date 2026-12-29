import { describe, expect, it } from "bun:test";
import { doc, drive, type As } from "./drive";
import { fakeBrain, type FakeBrain } from "./fake-brain";
import { entity } from "./fake-reader";

const SYNC = { "x-brain-sync": "1" };
const laptop: As = { user: "laptop" };
const usage = { promptTokens: 1, completionTokens: 1, totalTokens: 2 };

function library(): FakeBrain {
  return fakeBrain([
    entity("note", "tea", {
      content: doc("Tea"),
      metadata: { title: "Tea, properly" },
    }),
    entity("post", "brewing", {
      content: doc("Brewing"),
      metadata: { title: "Brewing well" },
    }),
    entity("post", "board-only", {
      content: doc("Board"),
      visibility: "restricted",
    }),
  ]);
}

const post = (body: unknown): { body: string; headers: typeof SYNC } => ({
  body: JSON.stringify(body),
  headers: SYNC,
});

/**
 * A sync client's person asks their brain a question from their notes app.
 * The drive says who they are and what they have open, and hands the turn
 * to the interface that holds the agent. What comes back is the answer as
 * a notes app can show it: text, sources as files, and what waits for a yes.
 */
describe("asking the brain through the drive", () => {
  it("asks as the person, and answers with the text and the conversation", async () => {
    const brain = library();
    const dav = drive(brain);

    const response = await dav("POST", "/dav/.brain/ask", {
      as: laptop,
      ...post({ question: "What do I know about tea?" }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      conversation: "ask-new",
      text: "You steep it.",
      sources: [],
      confirmations: [],
    });
    expect(brain.asked).toEqual([
      {
        asker: {
          userId: "laptop",
          personId: "prsn_laptop",
          displayName: "laptop",
          permissionLevel: "trusted",
          isAnchor: false,
        },
        interfaceType: "obsidian",
        channelName: "Obsidian",
        question: "What do I know about tea?",
      },
    ]);
  });

  it("continues a conversation, and says what the person has open", async () => {
    const brain = library();
    const dav = drive(brain);

    await dav("POST", "/dav/.brain/ask", {
      as: laptop,
      ...post({
        question: "And this one?",
        conversation: "ask-7",
        path: "tea.md",
      }),
    });

    expect(brain.asked[0]).toMatchObject({
      conversationId: "ask-7",
      entry: {
        entityType: "note",
        id: "tea",
        title: "Tea, properly",
        content: doc("Tea"),
      },
    });
  });

  it("says nothing is open for a path that names no entry the person may see", async () => {
    const brain = library();
    const dav = drive(brain);

    await dav("POST", "/dav/.brain/ask", {
      as: laptop,
      ...post({ question: "What is this?", path: "post/board-only.md" }),
    });

    expect(brain.asked).toHaveLength(1);
    expect(brain.asked[0]?.entry).toBeUndefined();
  });

  it("names each source as its file, and what waits for a yes", async () => {
    const brain = library();
    brain.agentSays = {
      text: "It is in your post.",
      usage,
      cards: [
        {
          kind: "sources",
          id: "sources-1",
          sources: [
            {
              id: "s1",
              source: "post",
              title: "Brewing well",
              entityType: "post",
              entityId: "brewing",
              excerpt: "Steep it for three minutes.",
            },
            {
              id: "s2",
              source: "post",
              title: "Board",
              entityType: "post",
              entityId: "board-only",
            },
            { id: "s3", source: "web", url: "https://example.com/tea" },
          ],
        },
      ],
      pendingConfirmations: [
        {
          id: "approve-1",
          toolName: "system_create",
          summary: 'Create the link "Tea shop"?',
          preview: "A link to https://example.com/tea",
          args: { secret: "not for the client" },
        },
      ],
    };
    const dav = drive(brain);

    const response = await dav("POST", "/dav/.brain/ask", {
      as: laptop,
      ...post({ question: "Where?" }),
    });

    expect(await response.json()).toEqual({
      conversation: "ask-new",
      text: "It is in your post.",
      sources: [
        {
          title: "Brewing well",
          path: "post/brewing.md",
          excerpt: "Steep it for three minutes.",
        },
        // One the person may not see as a file is named without one.
        { title: "Board" },
        { title: "web", url: "https://example.com/tea" },
      ],
      confirmations: [
        {
          id: "approve-1",
          summary: 'Create the link "Tea shop"?',
          preview: "A link to https://example.com/tea",
        },
      ],
    });
  });

  it("names a source from another brain by its address, never as a file here", async () => {
    const brain = library();
    brain.agentSays = {
      text: "Yeehaa wrote on brewing.",
      usage,
      cards: [
        {
          kind: "sources",
          id: "sources-1",
          sources: [
            {
              id: "post:brewing",
              source: "post",
              title: "Brewing, elsewhere",
              entityType: "post",
              entityId: "brewing",
              url: "https://yeehaa.io/essays/brewing",
              address: "@yeehaa.io/post/brewing",
              brain: { name: "Yeehaa", url: "https://yeehaa.io" },
            },
            {
              // From a peer's answer that named no brain: the address says whose.
              id: "post:brewing-2",
              source: "post",
              title: "Brewing, no page",
              entityType: "post",
              entityId: "brewing",
              address: "@yeehaa.io/post/brewing-2",
            },
          ],
        },
      ],
    };
    const dav = drive(brain);

    const response = await dav("POST", "/dav/.brain/ask", {
      as: laptop,
      ...post({ question: "Who wrote on brewing?" }),
    });

    expect((await response.json()).sources).toEqual([
      {
        title: "Brewing, elsewhere",
        url: "https://yeehaa.io/essays/brewing",
        address: "@yeehaa.io/post/brewing",
      },
      { title: "Brewing, no page", address: "@yeehaa.io/post/brewing-2" },
    ]);
  });

  it("says a turn failed, and not what the brain's error was", async () => {
    const brain = library();
    brain.agentSays = {
      text: "",
      error: "401 from api.example.com with key sk-abc",
      usage,
    };
    const dav = drive(brain);

    const response = await dav("POST", "/dav/.brain/ask", {
      as: laptop,
      ...post({ question: "Hello?" }),
    });

    expect(await response.json()).toMatchObject({
      text: "",
      error: "Your brain could not answer this.",
    });
  });

  it("passes on the chat interface's reason when it refuses", async () => {
    const brain = library();
    brain.askRefusal = "There is no such conversation of yours.";
    const dav = drive(brain);

    const response = await dav("POST", "/dav/.brain/ask", {
      as: laptop,
      ...post({ question: "Hello?", conversation: "someone-elses" }),
    });

    expect(response.status).toBe(409);
    expect(await response.text()).toBe(
      "There is no such conversation of yours.",
    );
  });

  it("takes a small body, and short names only", async () => {
    const brain = library();
    const dav = drive(brain);

    const big = await dav("POST", "/dav/.brain/ask", {
      as: laptop,
      headers: SYNC,
      body: JSON.stringify({ question: "Hi", pad: "x".repeat(70_000) }),
    });
    const longConversation = await dav("POST", "/dav/.brain/ask", {
      as: laptop,
      ...post({ question: "Hi", conversation: "c".repeat(300) }),
    });
    const longApproval = await dav("POST", "/dav/.brain/ask/confirm", {
      as: laptop,
      ...post({
        conversation: "ask-7",
        approval: "a".repeat(300),
        confirmed: true,
      }),
    });

    expect(big.status).toBe(413);
    expect(longConversation.status).toBe(400);
    expect(longApproval.status).toBe(400);
    expect(brain.asked).toEqual([]);
    expect(brain.askConfirmed).toEqual([]);
  });

  it("cannot be locked away from others", async () => {
    const brain = library();
    const dav = drive(brain);

    const locked = await dav("LOCK", "/dav/.brain/ask", {
      as: { user: "desktop" },
      headers: { timeout: "Second-600" },
      body: "<lockinfo/>",
    });
    const response = await dav("POST", "/dav/.brain/ask", {
      as: laptop,
      ...post({ question: "Hello?" }),
    });

    expect(locked.status).toBe(403);
    expect(response.status).toBe(200);
  });

  it("needs a question", async () => {
    const brain = library();
    const dav = drive(brain);

    const empty = await dav("POST", "/dav/.brain/ask", {
      as: laptop,
      ...post({ question: "" }),
    });
    const noise = await dav("POST", "/dav/.brain/ask", {
      as: laptop,
      headers: SYNC,
      body: "not json",
    });

    expect(empty.status).toBe(400);
    expect(noise.status).toBe(400);
    expect(brain.asked).toEqual([]);
  });

  it("is unavailable on a brain with nothing that holds the agent", async () => {
    const brain = library();
    brain.chatAvailable = false;
    const dav = drive(brain);

    const response = await dav("POST", "/dav/.brain/ask", {
      as: laptop,
      ...post({ question: "Hello?" }),
    });

    expect(response.status).toBe(503);
  });

  it("is for a sync client with an app password that may save", async () => {
    const brain = library();
    const dav = drive(brain);

    const readOnly = await dav("POST", "/dav/.brain/ask", {
      as: { ...laptop, access: "read" },
      ...post({ question: "Hello?" }),
    });
    const mount = await dav("POST", "/dav/.brain/ask", {
      as: laptop,
      body: JSON.stringify({ question: "Hello?" }),
    });

    expect(readOnly.status).toBe(403);
    expect(mount.status).toBe(405);
    expect(brain.asked).toEqual([]);
  });
});

describe("a yes or no through the drive", () => {
  it("is passed on as the person, and answered as a turn is", async () => {
    const brain = library();
    brain.agentSays = { text: "Created.", usage };
    const dav = drive(brain);

    const response = await dav("POST", "/dav/.brain/ask/confirm", {
      as: laptop,
      ...post({
        conversation: "ask-7",
        approval: "approve-1",
        confirmed: true,
      }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      conversation: "ask-7",
      text: "Created.",
      sources: [],
      confirmations: [],
    });
    expect(brain.askConfirmed).toEqual([
      {
        asker: {
          userId: "laptop",
          personId: "prsn_laptop",
          displayName: "laptop",
          permissionLevel: "trusted",
          isAnchor: false,
        },
        interfaceType: "obsidian",
        channelName: "Obsidian",
        conversationId: "ask-7",
        approvalId: "approve-1",
        confirmed: true,
      },
    ]);
  });

  it("needs all three: the conversation, the approval and the answer", async () => {
    const brain = library();
    const dav = drive(brain);

    const response = await dav("POST", "/dav/.brain/ask/confirm", {
      as: laptop,
      ...post({ conversation: "ask-7", approval: "approve-1" }),
    });

    expect(response.status).toBe(400);
    expect(brain.askConfirmed).toEqual([]);
  });

  it("passes on a refusal", async () => {
    const brain = library();
    brain.askRefusal = "There is no such conversation of yours.";
    const dav = drive(brain);

    const response = await dav("POST", "/dav/.brain/ask/confirm", {
      as: laptop,
      ...post({ conversation: "x", approval: "a", confirmed: false }),
    });

    expect(response.status).toBe(409);
  });
});
