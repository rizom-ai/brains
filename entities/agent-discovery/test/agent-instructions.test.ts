import { describe, expect, it } from "bun:test";
import { getAgentDiscoveryInstructions } from "../src/lib/agent-instructions";

describe("getAgentDiscoveryInstructions", () => {
  it("distinguishes a question for the same peer from finding an expert", () => {
    const instructions = getAgentDiscoveryInstructions();
    expect(instructions).toContain("To find an expert or recommend a peer");
    expect(instructions).toContain(
      "For a follow-up to that peer about its skills, propose a fresh agent_call to the same id for review",
    );
    expect(instructions).toContain("Drafts stay here without tools");
    expect(instructions).toContain(
      "Peer messages require recipient and text review",
    );
  });

  it("keeps the stable agent tool contracts concise", () => {
    const instructions = getAgentDiscoveryInstructions();

    expect(instructions.length).toBeLessThan(2_000);
    for (const toolName of [
      "system_list",
      "system_search",
      "system_update",
      "agent_connect",
      "agent_call",
      "agent_set_standing",
      "network_ask",
    ]) {
      expect(instructions).toContain(toolName);
    }
    expect(instructions).toContain(
      "agent_set_standing with level is the only way to grant inbound A2A trust; level public or archiving revokes it.",
    );
    expect(instructions).toContain(
      "approve, restore or archive a saved agent with agent_set_standing;",
    );
    expect(instructions).toContain(
      "call agent_set_standing directly when it is callable",
    );
    expect(instructions).toContain("Never substitute agent_connect");
    // A named domain is the contact's id: approving it is one update, with
    // no search, get, or list to find a record the request already names.
    expect(instructions).toContain("An agent's id is its domain");
    expect(instructions).toContain(
      "with that id as agent and contact approved or archived",
    );
    expect(instructions).toContain(
      "never run system_search, system_get, or system_list first",
    );
    expect(instructions).toContain(
      "agent_connect only to verify and save a new domain/URL",
    );
    expect(instructions).toContain("returned entity id/domain");
    expect(instructions).toContain("search agents once");
    expect(instructions).toContain("use only a clear name match");
    expect(instructions).toContain("Report a refused save separately");
    expect(instructions).toContain("I couldn't find a clear match for <name>");
    expect(instructions).toContain(
      "Omit other hits, even a refused save target",
    );
    expect(instructions).toContain(
      "Without agent_call, refuse individual contact without tools",
    );
    expect(instructions).not.toContain(
      "first resolve it with one system_search",
    );
    expect(instructions).toContain("never recommend archived contacts");
    expect(instructions).toContain("using only the requested topic verbatim");
    // A recommendation is one search; listing the directory first only adds a
    // model step.
    expect(instructions).toContain(
      "scoped to entityType agent, and no system_list, using only the requested topic verbatim",
    );
    expect(instructions).toContain(
      "only for an explicit network question, never instead of a named peer or a local search",
    );
  });
});
