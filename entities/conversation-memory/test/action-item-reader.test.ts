import { describe, expect, it } from "bun:test";
import { inNextForm } from "@brains/action-items";
import { generateMarkdown } from "@brains/utils/markdown-frontmatter";
import { actionItem } from "../src/memory-entities";

describe("an action item to a reader", () => {
  const next = inNextForm({
    content:
      "# Action item: Renew the contract\n\nCompare the two offers.\n\n## Notes\n\n- Ana: second offer includes backups",
    frontmatter: {
      status: "doing",
      assignedTo: [{ name: "Ana Reyes", id: "user:usr_ana" }],
      requestedBy: [{ name: "Bo", id: "user:usr_bo" }],
      dueDate: "2027-01-15",
      conversationId: "conv_private",
    },
  });
  const stored = generateMarkdown(next.frontmatter, next.content);

  it("names its status, people and due date, and nothing the Board keeps internal", () => {
    expect(actionItem.reader).toMatchObject({
      fields: [
        { key: "status", label: "Status", values: { doing: "Doing" } },
        { key: "assignedTo", label: "Assigned to" },
        { key: "requestedBy", label: "Requested by" },
        { key: "dueDate", label: "Due" },
      ],
    });
  });

  it("reads as the card's own text, without its heading, Notes or People ids", () => {
    expect(stored).toContain("user:usr_ana");
    const body = actionItem.reader?.body?.(stored);
    expect(body).toBe("Compare the two offers.");
  });
});
