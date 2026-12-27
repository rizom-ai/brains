import type { RuntimeOperatorActionControl } from "@brains/sdk/internal/service-runtime";
import { useCallback } from "react";
import { z } from "@brains/utils/zod";
import type { LifecycleStepRequest, LifecycleStepResult } from "./api";
import { invalidateAfterWorkspaceAction } from "./queries";
import { lifecycleWorkspaceFor } from "./studio-app-model";
import { checkCardSave } from "./card-save";
import { useStudioApi } from "./studio-api-context";
import { studioPrincipalId } from "./ui-utils";

const preparedConfirmationSchema = z.object({
  kind: z.literal("prepared-confirmation"),
  token: z.string(),
  summary: z.string(),
  expiresAt: z.string(),
});

/** What a step's action answers: anything but an explicit failure is done. */
const stepOutcomeSchema = z.union([
  z.object({
    success: z.literal(false),
    error: z.string().optional(),
    code: z.string().optional(),
  }),
  z.looseObject({ success: z.literal(true).optional() }),
]);

import type { QueryClient, UseMutationResult } from "@tanstack/react-query";
import type { StudioWorkspaceInfo } from "./api";
import type { DeclarativeWorkspaceActionInput } from "./mutations";
import type { EditorMode } from "./editor-workflow";
import type { SaveState } from "./editor-workflow";

export interface WorkspaceActionsInput {
  queryClient: QueryClient;
  workspaces: StudioWorkspaceInfo[];
  activeWorkspaceId: string | null;
  entityType: string | null;
  mode: EditorMode;
  publishable: boolean;
  declarativeWorkspaceActionMutation: UseMutationResult<
    unknown,
    Error,
    DeclarativeWorkspaceActionInput
  >;
  /** Re-open the acted-on entity so the editor shows the action's result. */
  openEntity: (id: string, nextState?: SaveState) => void;
}

export interface WorkspaceActions {
  /** Takes one of an entry's lifecycle steps through its type's workspace. */
  performLifecycleStep: (
    request: LifecycleStepRequest,
  ) => Promise<LifecycleStepResult>;
  performDeclarativeAction: (
    action: RuntimeOperatorActionControl,
  ) => Promise<unknown>;
}

/**
 * Actions a workspace exposes: an entry's lifecycle steps, prepared first
 * when they ask for a confirmation, and the generic declarative action a rendered workspace dispatches.
 * Both invalidate the workspace's data once the action has taken effect.
 */
export function useWorkspaceActions(
  input: WorkspaceActionsInput,
): WorkspaceActions {
  const {
    queryClient,
    workspaces,
    activeWorkspaceId,
    entityType,
    mode,
    publishable,
    declarativeWorkspaceActionMutation,
    openEntity,
  } = input;

  const performLifecycleStep = useCallback(
    async (request: LifecycleStepRequest): Promise<LifecycleStepResult> => {
      const workspace = lifecycleWorkspaceFor(workspaces, request.entityType);
      if (!workspace) throw new Error("No workspace moves this entry along");
      const openEntry =
        mode.kind === "edit" &&
        entityType === request.entityType &&
        mode.entity.id === request.entityId
          ? mode.entity
          : undefined;
      const action = {
        actionId: request.step.action,
        label: request.step.label,
        input: {
          entityType: request.entityType,
          entityId: request.entityId,
          // A confirmation protects changes after preparation. Also bind the
          // request to what the person actually saw before pressing the button.
          ...(publishable &&
            openEntry && { expectedContentHash: openEntry.contentHash }),
        },
      };
      // A fixed question needs no server: the operator answers it here.
      if (request.step.asks && !request.confirmed) {
        return {
          needsConfirmation: true,
          summary: request.step.asks,
          token: "",
        };
      }
      // A step that asks first is prepared; the operator confirms its summary.
      if (request.step.confirms && !request.confirmationToken) {
        const prepared = preparedConfirmationSchema.safeParse(
          await declarativeWorkspaceActionMutation.mutateAsync({
            workspaceId: workspace.id,
            action: { ...action, invocation: { mode: "prepare" } },
          }),
        );
        if (!prepared.success) {
          throw new Error("The confirmation is unavailable");
        }
        return {
          needsConfirmation: true,
          summary: prepared.data.summary,
          token: prepared.data.token,
        };
      }
      const raw = stepOutcomeSchema.safeParse(
        await declarativeWorkspaceActionMutation.mutateAsync({
          workspaceId: workspace.id,
          action: request.confirmationToken
            ? {
                ...action,
                invocation: {
                  mode: "execute",
                  token: request.confirmationToken,
                },
              }
            : action,
        }),
      );
      if (!raw.success) throw new Error("The step returned an invalid result");
      if (raw.data.success === false) {
        return {
          success: false,
          error: raw.data.error ?? "The step failed",
          ...(raw.data.code ? { code: raw.data.code } : {}),
        };
      }
      await invalidateAfterWorkspaceAction(queryClient, workspace.id);
      if (openEntry) openEntity(request.entityId);
      return { success: true };
    },
    [
      entityType,
      mode,
      publishable,
      openEntity,
      queryClient,
      declarativeWorkspaceActionMutation,
      workspaces,
    ],
  );

  const api = useStudioApi();
  const performDeclarativeAction = useCallback(
    async (action: RuntimeOperatorActionControl): Promise<unknown> => {
      if (!activeWorkspaceId) {
        throw new Error("Declarative workspace is unavailable");
      }
      try {
        const principal = studioPrincipalId();
        const result = await declarativeWorkspaceActionMutation
          .mutateAsync({
            workspaceId: activeWorkspaceId,
            action,
          })
          .catch(async (error: unknown) => {
            if (
              activeWorkspaceId !== "action-board:board" ||
              action.actionId !== "reword"
            )
              throw error;
            await checkCardSave(api, action, principal, error);
            return {};
          });
        if (action.invocation?.mode !== "prepare")
          await invalidateAfterWorkspaceAction(queryClient, activeWorkspaceId);
        return result;
      } finally {
        declarativeWorkspaceActionMutation.reset();
      }
    },
    [activeWorkspaceId, api, declarativeWorkspaceActionMutation, queryClient],
  );

  return { performLifecycleStep, performDeclarativeAction };
}
