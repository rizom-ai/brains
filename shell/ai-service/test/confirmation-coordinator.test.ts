import { describe, it, expect, mock } from "bun:test";
import { createActor, fromPromise, type Actor } from "xstate";
import {
  agentMachine,
  type AgentMachineContext,
  type RuntimePendingConfirmation,
} from "../src/agent-machine";
import {
  canConfirmPendingAction,
  ConfirmationCoordinator,
  resolveConfirmationContext,
} from "../src/confirmation-coordinator";

type Requester = RuntimePendingConfirmation["requester"];

function pendingConfirmation(
  requester: Omit<Requester, "shownAt"> & Partial<Requester>,
): RuntimePendingConfirmation {
  return {
    id: "approval:call-1",
    requestedAt: Date.now(),
    toolName: "delete_note",
    summary: "Delete note?",
    args: { noteId: "123" },
    requester: { shownAt: requester.userPermissionLevel, ...requester },
  };
}

function machineContext(
  overrides?: Partial<AgentMachineContext>,
): AgentMachineContext {
  return {
    conversationId: "conv-a",
    message: "delete my note",
    interfaceType: "matrix",
    interfaceId: undefined,
    channelId: "channel-1",
    channelName: "General",
    userPermissionLevel: "admin",
    sharedPlace: undefined,
    isAnchor: false,
    actor: null,
    source: null,
    attachments: [],
    guestExecution: undefined,
    guestScreening: undefined,
    signal: undefined,
    response: null,
    pendingConfirmations: [],
    expiredApprovalIds: [],
    activeConfirmation: null,
    error: null,
    providerDeclined: false,
    ...overrides,
  };
}

function coordinatorFor(
  actor: Actor<typeof agentMachine>,
  persist: () => Promise<void> = async (): Promise<void> => undefined,
): ConfirmationCoordinator {
  return new ConfirmationCoordinator(
    {
      peek: (): typeof actor => actor,
      scheduleEviction: (): void => undefined,
    },
    persist,
  );
}

describe("pending approvals", () => {
  it("keeps the other approval after a failure and returns to idle after the last one fails", async () => {
    const first = pendingConfirmation({ userPermissionLevel: "admin" });
    const second = { ...first, id: "approval:call-2" };
    const machine = agentMachine.provide({
      actors: {
        executeConfirmedAction: fromPromise(async () => {
          throw new Error("Execution failed");
        }),
      },
    });
    const actor = createActor(machine, {
      snapshot: machine.resolveState({
        value: "awaitingConfirmation",
        context: machineContext({
          pendingConfirmations: [first, second],
          groupReads: new Set(["previous-group"]),
        }),
      }),
    }).start();
    try {
      const coordinator = coordinatorFor(actor);
      const caller = {
        userPermissionLevel: "admin" as const,
        channelId: "other",
      };
      const failed = await coordinator.run("conv-a", true, first.id, caller);
      expect(failed.failureCause).toBe("Execution failed");
      const waiting = actor.getSnapshot();
      expect(waiting.matches("awaitingConfirmation")).toBe(true);
      expect(waiting.context.pendingConfirmations).toEqual([second]);
      expect(waiting.context.activeConfirmation).toBeNull();
      expect(waiting.context.channelId).toBe("other");
      expect(waiting.context.groupReads).toBeUndefined();

      const last = await coordinator.run("conv-a", true, second.id, caller);
      expect(last.failureCause).toBe("Execution failed");
      expect(actor.getSnapshot().matches("idle")).toBe(true);
      expect(actor.getSnapshot().context.pendingConfirmations).toEqual([]);
    } finally {
      actor.stop();
    }
  });

  it("expires a request after 15 minutes by default, not 14", async () => {
    const first = {
      ...pendingConfirmation({ userPermissionLevel: "admin" }),
      requestedAt: Date.now() - 15 * 60_000,
    };
    const second = {
      ...pendingConfirmation({ userPermissionLevel: "admin" }),
      id: "approval:call-2",
      requestedAt: Date.now() - 14 * 60_000,
    };
    const actor = createActor(agentMachine, {
      snapshot: agentMachine.resolveState({
        value: "awaitingConfirmation",
        context: machineContext({ pendingConfirmations: [first, second] }),
      }),
    }).start();
    try {
      const persist = mock(async () => undefined);
      const coordinator = coordinatorFor(actor, persist);
      expect(coordinator.remainingLifetime(actor)).toBeLessThanOrEqual(0);
      await coordinator.expire(actor);
      expect(actor.getSnapshot().context.pendingConfirmations).toEqual([
        second,
      ]);
      expect(coordinator.remainingLifetime(actor)).toBeGreaterThan(0);
      expect(coordinator.remainingLifetime(actor)).toBeLessThanOrEqual(60_000);
      expect(
        (
          await coordinator.run("conv-a", true, first.id, {
            userPermissionLevel: "admin",
          })
        ).text,
      ).toContain("expired");
      expect(persist).toHaveBeenCalledTimes(1);
      expect(
        (
          await coordinator.run("conv-a", false, second.id, {
            userPermissionLevel: "admin",
          })
        ).text,
      ).toContain("cancelled");
      expect(actor.getSnapshot().matches("idle")).toBe(true);
    } finally {
      actor.stop();
    }
  });
});

describe("canConfirmPendingAction", () => {
  it("always allows an administrator", () => {
    const confirmation = pendingConfirmation({
      actorKey: "alice",
      userPermissionLevel: "trusted",
    });

    expect(
      canConfirmPendingAction(confirmation, {
        userPermissionLevel: "admin",
        actor: {
          identity: { kind: "external", externalActorId: "someone-else" },
          interfaceType: "matrix",
          role: "user",
        },
      }),
    ).toBe(true);
  });

  it("rejects a different actor when the requester is pinned", () => {
    const confirmation = pendingConfirmation({
      actorKey: "alice",
      userPermissionLevel: "public",
    });

    expect(
      canConfirmPendingAction(confirmation, {
        userPermissionLevel: "trusted",
        actor: {
          identity: { kind: "user", userId: "bob", canonicalId: "bob" },
          interfaceType: "matrix",
          role: "user",
        },
      }),
    ).toBe(false);
  });

  it("matches the requester by stable user identity", () => {
    const confirmation = pendingConfirmation({
      actorKey: "user:alice",
      userPermissionLevel: "public",
    });

    expect(
      canConfirmPendingAction(confirmation, {
        userPermissionLevel: "public",
        actor: {
          identity: { kind: "user", userId: "alice", canonicalId: "alice" },
          interfaceType: "matrix",
          role: "user",
        },
      }),
    ).toBe(true);
  });

  it("requires the caller to meet the requester's permission level", () => {
    const confirmation = pendingConfirmation({
      userPermissionLevel: "trusted",
    });

    expect(
      canConfirmPendingAction(confirmation, {
        userPermissionLevel: "public",
        actor: null,
      }),
    ).toBe(false);
    expect(
      canConfirmPendingAction(confirmation, {
        userPermissionLevel: "trusted",
        actor: null,
      }),
    ).toBe(true);
  });
});

describe("resolveConfirmationContext", () => {
  it("requires an explicit caller permission level", () => {
    expect(resolveConfirmationContext(undefined, machineContext())).toBe(null);
    expect(
      resolveConfirmationContext({ interfaceType: "matrix" }, machineContext()),
    ).toBe(null);
  });

  it("falls back to the machine context for transport fields", () => {
    const resolved = resolveConfirmationContext(
      { userPermissionLevel: "trusted" },
      machineContext({
        interfaceType: "discord",
        channelId: "channel-9",
        channelName: "Ops",
      }),
    );

    expect(resolved).toEqual({
      interfaceType: "discord",
      interfaceId: undefined,
      channelId: "channel-9",
      channelName: "Ops",
      userPermissionLevel: "trusted",
      sharedPlace: undefined,
      isAnchor: false,
      actor: null,
      source: null,
    });
  });

  it("prefers the caller's own transport fields and identity", () => {
    const actor = {
      identity: {
        kind: "user" as const,
        userId: "alice",
        canonicalId: "alice",
      },
      interfaceType: "matrix",
      role: "user" as const,
    };
    const resolved = resolveConfirmationContext(
      {
        userPermissionLevel: "admin",
        interfaceType: "matrix",
        channelId: "channel-2",
        channelName: "Direct",
        isAnchor: true,
        actor,
      },
      machineContext(),
    );

    expect(resolved).toEqual({
      interfaceType: "matrix",
      interfaceId: undefined,
      channelId: "channel-2",
      channelName: "Direct",
      userPermissionLevel: "admin",
      sharedPlace: undefined,
      isAnchor: true,
      actor,
      source: null,
    });
  });
});
