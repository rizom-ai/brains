/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import {
  OperatorActionButton,
  OperatorViewRenderer,
  OperatorQuerySwitch,
  type OperatorOpenDetail,
} from "@brains/operator-view-react";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactElement,
} from "react";
import { useNoteDrafts } from "./studio-note-drafts";
import { usePhoneLayout } from "./use-phone-layout";
import { phoneInbox } from "./studio-inbox";
import { workspaceClassName } from "./studio-workspace.styles";
import { StudioStatus } from "./studio-status";
import { STUDIO_OPERATOR_COMPONENTS } from "./app-controls";
import type { StudioWorkspaceQuery } from "./queries";
import { StudioPageHead } from "./studio-page-head";

import type { StudioAppViewProps } from "./app-view-props";
import type { StudioAppModel } from "./studio-app-model";

const newCardFields = new Set(["title", "text", "dueDate", "assigneeId"]);

/** The Board's create form lives in the page head, outside the list renderer. */
function NewCardAction(props: {
  action: Parameters<StudioAppViewProps["performDeclarativeAction"]>[0];
  onAction: StudioAppViewProps["performDeclarativeAction"];
  opened: boolean;
}): ReactElement {
  const notes = useNoteDrafts();
  const { fields, saving } = useSyncExternalStore(
    notes.subscribe,
    notes.readNewCard,
    notes.readNewCard,
  );
  return (
    <OperatorActionButton
      primary
      opened={props.opened}
      action={saving ? { ...props.action, disabled: true } : props.action}
      onAction={(action) => notes.submitNewCard(() => props.onAction(action))}
      onDiscardDraft={
        !saving && Object.keys(fields).length
          ? (): void => notes.discardNewCard()
          : undefined
      }
      components={{
        ...STUDIO_OPERATOR_COMPONENTS,
        textDraft: (_, field) =>
          newCardFields.has(field)
            ? {
                value: fields[field] ?? "",
                change: (value) => notes.updateNewCard(field, value),
              }
            : undefined,
      }}
    />
  );
}

export function StudioWorkspacePane(
  props: StudioAppViewProps & { model: StudioAppModel },
): ReactElement | null {
  const {
    activeWorkspaceId,
    workspaceError,
    declarativeWorkspaceData,
    workspaceQuery,
    openWorkspaceEntity,
    openWorkspaceLaunch,
    performDeclarativeAction,
    onWorkspaceQueryChange,
  } = props;
  const { declarativeHead } = props.model;
  const phone = usePhoneLayout();
  const compactBoard = phone && activeWorkspaceId === "action-board:board";
  const compactRows =
    phone &&
    (activeWorkspaceId === "admin:administration" ||
      activeWorkspaceId === "unified-inbox:inbox");
  const changeQuery = (query: StudioWorkspaceQuery): void => {
    if (activeWorkspaceId)
      onWorkspaceQueryChange(activeWorkspaceId, query, query);
  };
  const inbox =
    phone &&
    activeWorkspaceId === "unified-inbox:inbox" &&
    declarativeWorkspaceData
      ? phoneInbox(declarativeWorkspaceData, workspaceQuery, changeQuery)
      : null;
  const notes = useNoteDrafts();
  const cards = useSyncExternalStore(
    notes.subscribe,
    notes.readCards,
    notes.readCards,
  );
  const cardId = (
    action: Parameters<typeof performDeclarativeAction>[0],
  ): string | undefined => {
    const input = action.input;
    return activeWorkspaceId === "action-board:board" &&
      action.actionId === "note" &&
      input &&
      typeof input === "object" &&
      "id" in input &&
      typeof input["id"] === "string"
      ? input["id"]
      : undefined;
  };
  // An open item (an inbox message, a board card) is a screen of its own on a
  // phone: the top bar leads back to the list it opened from.
  const [detail, setDetail] = useState<OperatorOpenDetail | null>(null);
  // Reached from ⌘K to fill in an action: its form opens, once.
  const [wanted] = useState(() =>
    typeof window === "undefined"
      ? ""
      : window.location.hash.replace(/^#action-/, ""),
  );
  useEffect(() => {
    if (!wanted || typeof window === "undefined") return;
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${window.location.search}`,
    );
  }, [wanted]);
  return workspaceError && !declarativeWorkspaceData ? (
    <main className={workspaceClassName("")}>
      <StudioStatus tone="error">
        {workspaceError}
        <Button type="button" variant="ghost" onClick={props.onRetryRead}>
          Retry
        </Button>
      </StudioStatus>
    </main>
  ) : declarativeWorkspaceData && declarativeHead ? (
    <div
      className={workspaceClassName(
        "studio-workspace-frame",
        compactBoard || compactRows,
      )}
    >
      {workspaceError && (
        <StudioStatus tone="error">
          Showing previously loaded content. {workspaceError}
          <Button type="button" variant="ghost" onClick={props.onRetryRead}>
            Retry
          </Button>
        </StudioStatus>
      )}
      <StudioPageHead
        model={declarativeHead}
        barMode={declarativeHead.primaryAction ? "labelled" : undefined}
        {...(detail
          ? {
              back: { label: declarativeHead.title, onBack: detail.close },
              itemOpen: true,
            }
          : {})}
        {...(declarativeWorkspaceData.view.headQuery && activeWorkspaceId
          ? {
              control: (
                <OperatorQuerySwitch
                  control={declarativeWorkspaceData.view.headQuery}
                  query={workspaceQuery}
                  onQueryChange={(query) =>
                    onWorkspaceQueryChange(activeWorkspaceId, query, query)
                  }
                />
              ),
            }
          : {})}
        {...(declarativeHead.primaryAction
          ? {
              action:
                activeWorkspaceId === "action-board:board" &&
                declarativeHead.primaryAction.actionId === "create" ? (
                  <NewCardAction
                    action={declarativeHead.primaryAction}
                    opened={wanted === "create"}
                    onAction={performDeclarativeAction}
                  />
                ) : (
                  <OperatorActionButton
                    action={declarativeHead.primaryAction}
                    primary
                    opened={
                      wanted !== "" &&
                      declarativeHead.primaryAction.actionId === wanted
                    }
                    onAction={performDeclarativeAction}
                    components={STUDIO_OPERATOR_COMPONENTS}
                  />
                ),
            }
          : {})}
      />
      {inbox?.summary}
      <OperatorViewRenderer
        key={activeWorkspaceId}
        data={inbox?.data ?? declarativeWorkspaceData}
        components={{
          ...STUDIO_OPERATOR_COMPONENTS,
          compactMatrix: compactBoard,
          compactRows,
          stretchRows: phone,
          textDraft: (action, field) => {
            const id = cardId(action);
            return id && field === "text"
              ? {
                  value: cards.get(id) ?? "",
                  change: (text) => notes.updateCard(id, text),
                }
              : undefined;
          },
        }}
        renderHead={false}
        onDetailChange={setDetail}
        onOpenEntity={openWorkspaceEntity}
        onLaunch={openWorkspaceLaunch}
        onAction={async (action) => {
          const id = cardId(action);
          const submitted = id && cards.get(id);
          const result = await performDeclarativeAction(action);
          // Board returns an empty outcome on success; a status explains why
          // the card could not be updated and the author needs to try again.
          if (
            id &&
            submitted &&
            result &&
            typeof result === "object" &&
            !("status" in result)
          )
            notes.savedCard(id, submitted);
          return result;
        }}
        query={workspaceQuery}
        onQueryChange={activeWorkspaceId ? changeQuery : undefined}
      />
    </div>
  ) : null;
}
