/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import { VisuallyHidden } from "radix-ui";
import {
  OperatorActionButton,
  OperatorViewRenderer,
  OperatorQuerySwitch,
  type OperatorOpenDetail,
} from "@brains/operator-view-react";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement,
} from "react";
import { useNoteDrafts } from "./studio-note-drafts";
import { isRecord } from "@brains/utils/is-record";
import { noteAudienceLabel } from "./studio-home-model";
import { usePhoneLayout } from "./use-phone-layout";
import { ForYou } from "./for-you";
import { studioPrincipalId } from "./ui-utils";
import { phoneInbox } from "./studio-inbox";
import { boardColumn, calendarPlace } from "./tab-places";
import { workspaceClassName } from "./studio-workspace.styles";
import { StudioStatus } from "./studio-status";
import { STUDIO_OPERATOR_COMPONENTS } from "./app-controls";
import type { StudioWorkspaceQuery } from "./queries";
import { StudioPageHead } from "./studio-page-head";
import { ProjectViews } from "./project-views";
import { headStyles } from "./studio-page-head.styles";
import { WorkspaceRecordShare } from "./workspace-record-share";
import { StudioAskToggle } from "./studio-ask-toggle";
import { askStyles } from "./studio-ask-panel.styles";
import { AskBesidePage, AskBesideRecord } from "./studio-open-record";
import { useAskSubject } from "./use-ask-subject";
import * as stylex from "@stylexjs/stylex";

import type { StudioAppViewProps } from "./app-view-props";
import type { StudioAppModel } from "./studio-app-model";

const newCardFields = new Set(["title", "text", "dueDate", "assigneeId"]);

/** The project and the Board use the same bound form and in-memory draft. */
export function NewCardAction(props: {
  grouping: string | undefined;
  inProjectPage?: boolean;
  action: Parameters<StudioAppViewProps["performDeclarativeAction"]>[0];
  onAction: StudioAppViewProps["performDeclarativeAction"];
  opened: boolean;
}): ReactElement {
  const notes = useNoteDrafts();
  const input = props.action.input;
  const visibility = isRecord(input) ? input["expectedVisibility"] : undefined;
  const project = isRecord(input) ? input["project"] : undefined;
  const principal = studioPrincipalId();
  const scope = project
    ? JSON.stringify([principal, props.grouping, project, visibility])
    : "";
  const read = (): ReturnType<typeof notes.readNewCard> =>
    notes.readNewCard(scope);
  const { fields, saving, source, uncertain } = useSyncExternalStore(
    notes.subscribe,
    read,
    read,
  );
  const [requested] = useState(() => !scope && notes.cardRequested());
  useEffect(() => {
    if (!scope) notes.cardOpened();
  }, [notes, scope]);
  const audience = noteAudienceLabel(visibility);
  const unsafe =
    source &&
    (!audience || (source.visibility === "shared" && visibility === "public"));
  return (
    <OperatorActionButton
      key={scope}
      primary={!props.inProjectPage}
      opened={props.opened || (!scope && requested)}
      formHint={
        uncertain
          ? "Could not confirm this task. Check Tasks before trying again."
          : source
            ? unsafe
              ? "This task would reach a wider audience than the source note. It cannot be added."
              : `From “${source.title}” · ${audience}`
            : props.inProjectPage
              ? (audience ?? undefined)
              : undefined
      }
      action={
        saving || unsafe ? { ...props.action, disabled: true } : props.action
      }
      onAction={(action) =>
        notes.submitNewCard(async () => {
          if (scope && (!principal || principal !== studioPrincipalId()))
            throw new Error("Sign in again before creating a task.");
          if (!source) return props.onAction(action);
          if (unsafe || !isRecord(action.input))
            throw new Error(
              "Check the task audience before sharing this note.",
            );
          return props.onAction({
            ...action,
            input: {
              ...action.input,
              sourceNoteId: source.id,
              sourceNoteHash: source.hash,
            },
          });
        }, scope)
      }
      onDiscardDraft={
        !saving && (source || Object.keys(fields).length)
          ? (): void => notes.discardNewCard(scope)
          : undefined
      }
      components={{
        ...STUDIO_OPERATOR_COMPONENTS,
        textDraft: (_, field) =>
          newCardFields.has(field)
            ? {
                value: fields[field] ?? "",
                change: (value) => notes.updateNewCard(field, value, scope),
              }
            : undefined,
      }}
    />
  );
}

export function StudioWorkspacePane(
  props: Pick<
    StudioAppViewProps,
    | "activeWorkspaceId"
    | "workspaceError"
    | "declarativeWorkspaceData"
    | "workspaceQuery"
    | "openWorkspaceEntity"
    | "openWorkspaceLaunch"
    | "performDeclarativeAction"
    | "onWorkspaceQueryChange"
    | "ask"
    | "workspaces"
    | "workspaceProject"
    | "pageVersion"
    | "onRetryRead"
    | "groupings"
    | "selectWorkspace"
    | "projectGrouping"
    | "types"
  > & { model: Pick<StudioAppModel, "declarativeHead">; besideChat?: boolean },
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
  const frame = useRef<HTMLElement>(null);
  const interaction = useRef(0);
  const commentRow = useRef<string | undefined>(undefined);
  const returnToAsk = useRef<string | null>(null);
  const setAskOpen = props.ask?.setOpen;
  const editing = (): boolean =>
    !!frame.current?.querySelector(
      "textarea, [contenteditable=true], [role=dialog], form input:not([type=search])",
    ) ||
    Array.from(
      frame.current?.querySelectorAll<HTMLInputElement>("input[type=search]") ??
        [],
    ).some((field) => field.value !== field.defaultValue);
  useEffect(() => {
    const back = (): void => {
      if (returnToAsk.current === location.href) setAskOpen?.(true);
      returnToAsk.current = null;
    };
    window.addEventListener("popstate", back);
    return (): void => window.removeEventListener("popstate", back);
  }, [setAskOpen]);
  const noteInteraction = (): void => {
    interaction.current++;
  };

  const principal = studioPrincipalId();
  const lastMessage = useRef<string | null>(null);
  const selected = workspaceQuery["selected"];
  useEffect(() => {
    if (activeWorkspaceId !== "unified-inbox:inbox") {
      lastMessage.current = null;
      return;
    }
    // The detail replaces the list while loading. Wait for the rows, then
    // return to the message on either browser Back or Studio Back.
    if (typeof selected === "string") {
      lastMessage.current = selected;
      return;
    }
    if (!declarativeWorkspaceData || !lastMessage.current || !frame.current)
      return;
    const id = lastMessage.current;
    lastMessage.current = null;
    // The phone header removes its Back button one render after the list
    // returns. Move focus off it, but never interrupt a new focus choice.
    const active = document.activeElement;
    if (active !== document.body && !active?.matches(".studio-chrome-back"))
      return;
    const row = Array.from(
      frame.current.querySelectorAll<HTMLElement>("[data-row-id]"),
    ).find((item) => item.dataset["rowId"] === id);
    row?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [activeWorkspaceId, selected, declarativeWorkspaceData]);
  const phone = usePhoneLayout();
  const personal =
    activeWorkspaceId === "unified-inbox:inbox"
      ? props.workspaces.find((w) => w.id === "web-chat:chat")?.chatApiPath
      : undefined;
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
  const ask = props.ask;
  const active = props.workspaces.find(({ id }) => id === activeWorkspaceId);
  const project = props.workspaceProject;
  const calendar = active?.opens?.projectCalendar === true;
  const { record, page } = useAskSubject({
    detail,
    // The global Calendar's page-level Ask cannot represent project membership.
    active: project && calendar ? undefined : active,
    tell: ask?.setBeside,
  });
  const beside = record ?? page;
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
  const Surface = props.besideChat ? "section" : "main";
  return workspaceError && !declarativeWorkspaceData ? (
    <Surface className={workspaceClassName("")}>
      <StudioStatus tone="error">
        {workspaceError}
        <Button type="button" variant="ghost" onClick={props.onRetryRead}>
          Retry
        </Button>
      </StudioStatus>
    </Surface>
  ) : declarativeWorkspaceData && declarativeHead ? (
    // One shape with Ask open or closed, so opening it keeps the page's place.
    <div
      {...stylex.props(
        askStyles.row,
        !(ask?.open && beside) && askStyles.closed,
      )}
    >
      <Surface
        ref={frame}
        onInputCapture={(event) => {
          if (!(
            event.target instanceof HTMLInputElement ||
            event.target instanceof HTMLTextAreaElement
          ))
            noteInteraction();
        }}
        onClickCapture={(event) => {
          commentRow.current =
            activeWorkspaceId === "comments:comments" &&
            event.target instanceof Element
              ? event.target.closest<HTMLElement>("[data-row-id]")?.dataset[
                  "rowId"
                ]
              : undefined;
          if (!(
            event.target instanceof HTMLInputElement ||
            event.target instanceof HTMLTextAreaElement
          ))
            noteInteraction();
        }}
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
        {project && (
          // On a phone, what is open has the whole page.
          <div {...stylex.props(!!detail && headStyles.phoneHidden)}>
            <strong>{project.title}</strong>
            <ProjectViews
              selected={calendar ? "calendar" : "board"}
              project={project}
              workspaces={props.workspaces}
              chat={props.workspaces.some((w) => !!w.chatApiPath)}
              admitted={
                props.groupings?.items.find((g) => g.key === project.grouping)
                  ?.types ?? []
              }
              select={props.selectWorkspace}
            />
          </div>
        )}
        <StudioPageHead
          model={declarativeHead}
          barTitle={
            calendar
              ? declarativeHead.title.replace(
                  /^([A-Za-z]{3})[a-z]+ (\d{4})$/,
                  "$1 $2",
                )
              : undefined
          }
          barMode={declarativeHead.primaryAction ? "labelled" : undefined}
          {...(detail
            ? {
                back: { label: declarativeHead.title, onBack: detail.close },
                itemOpen: true,
                // The top bar has Ask; on a phone, where it has no room, this is it.
                itemAction: ask && record && (
                  <StudioAskToggle ask={ask} placement="only" />
                ),
              }
            : {})}
          {...((declarativeWorkspaceData.view.viewQuery ??
            declarativeWorkspaceData.view.headQuery) &&
          activeWorkspaceId
            ? {
                control: (
                  <div
                    {...stylex.props(
                      headStyles.switches,
                      !!(
                        (props.besideChat ?? (ask?.open && beside)) &&
                        declarativeWorkspaceData.view.viewQuery &&
                        declarativeWorkspaceData.view.headQuery
                      ) && headStyles.besideSwitches,
                    )}
                  >
                    {declarativeWorkspaceData.view.viewQuery && (
                      <OperatorQuerySwitch
                        control={declarativeWorkspaceData.view.viewQuery}
                        query={workspaceQuery}
                        onQueryChange={changeQuery}
                      />
                    )}
                    {declarativeWorkspaceData.view.headQuery && (
                      <OperatorQuerySwitch
                        control={declarativeWorkspaceData.view.headQuery}
                        query={workspaceQuery}
                        onQueryChange={(query) =>
                          changeQuery(
                            activeWorkspaceId === "action-board:board"
                              ? { ...query, card: undefined }
                              : query,
                          )
                        }
                      />
                    )}
                  </div>
                ),
              }
            : {})}
          {...((declarativeHead.primaryAction !== undefined ||
            (ask !== undefined && page !== null) ||
            (detail?.record !== undefined && activeWorkspaceId !== null)) && {
            action: (
              <div {...stylex.props(headStyles.actions)}>
                {/* The top bar has Ask; on a phone the page's action has its place. */}
                {ask && page && <StudioAskToggle ask={ask} placement="bar" />}
                {declarativeHead.primaryAction &&
                  (activeWorkspaceId === "action-board:board" &&
                  declarativeHead.primaryAction.actionId === "create" ? (
                    <NewCardAction
                      grouping={props.projectGrouping}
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
                  ))}
                {detail?.record && activeWorkspaceId && (
                  <WorkspaceRecordShare
                    workspaceId={activeWorkspaceId}
                    record={detail.record}
                  />
                )}
              </div>
            ),
          })}
        />
        {personal && <ForYou key={studioPrincipalId()} apiPath={personal} />}
        {inbox?.summary}
        {(activeWorkspaceId === "action-board:board" ||
          declarativeWorkspaceData.view.blocks.some(
            (block) =>
              block.type === "detail" && block.master.type === "matrix",
          ) ||
          (calendar && (project ?? props.besideChat))) && (
          <VisuallyHidden.Root asChild>
            <h2>
              {calendar
                ? project
                  ? "Project events"
                  : "Calendar entries"
                : "Tasks by status"}
            </h2>
          </VisuallyHidden.Root>
        )}
        <OperatorViewRenderer
          key={activeWorkspaceId}
          data={inbox?.data ?? declarativeWorkspaceData}
          components={{
            ...STUDIO_OPERATOR_COMPONENTS,
            compactMatrix: compactBoard,
            monthPlace: calendar ? calendarPlace : undefined,
            matrixColumn:
              activeWorkspaceId === "action-board:board"
                ? boardColumn(activeWorkspaceId)
                : undefined,
            persistButtonResults: activeWorkspaceId === "action-board:board",
            compactRows,
            stretchRows: phone,
            formState: (action) => {
              const id = cardId(action);
              const draft = id ? cards.get(id) : undefined;
              if (!draft) return undefined;
              if (!draft.retryRevision) return { pending: draft.saving };
              const changed =
                isRecord(action.input) &&
                action.input["notesRevision"] !== draft.retryRevision;
              return {
                pending: false,
                disabled: changed,
                review: changed
                  ? "Notes changed. If your note is there, clear the field. Otherwise edit it before adding it again."
                  : "Could not confirm this note. Check Notes before trying again.",
              };
            },
            textDraft: (action, field) => {
              const id = cardId(action);
              return id && field === "text"
                ? {
                    value: cards.get(id)?.text ?? "",
                    change: (text) => notes.updateCard(id, text),
                  }
                : undefined;
            },
          }}
          renderHead={false}
          onDetailChange={setDetail}
          onOpenEntity={
            activeWorkspaceId === "comments:comments"
              ? (type, id): void =>
                  openWorkspaceEntity(type, id, commentRow.current)
              : openWorkspaceEntity
          }
          onLaunch={openWorkspaceLaunch}
          onAction={async (action) => {
            const id = cardId(action);
            if (!id) return performDeclarativeAction(action);
            const input = action.input;
            if (!isRecord(input) || typeof input["notesRevision"] !== "string")
              throw new Error("Reopen the task before adding a note.");
            return notes.submitCardNote(
              id,
              input["notesRevision"],
              (notesRevision) =>
                performDeclarativeAction({
                  ...action,
                  input: { ...input, notesRevision },
                }),
            );
          }}
          query={workspaceQuery}
          onQueryChange={activeWorkspaceId ? changeQuery : undefined}
        />
      </Surface>
      {ask?.open && record && (
        <AskBesideRecord ask={ask} record={record} types={props.types} />
      )}
      {ask?.open && page && !record && (
        <AskBesidePage
          ask={ask}
          open={page}
          query={workspaceQuery}
          pageVersion={props.pageVersion}
          tool={workspaceError ? undefined : active?.presentTool}
          revision={() => interaction.current}
          editing={editing}
          follow={(query) => {
            if (!principal || principal !== studioPrincipalId() || editing())
              return;
            returnToAsk.current = location.href;
            ask.setOpen(false);
            props.selectWorkspace(page.page, query);
          }}
          show={(query) => {
            if (
              !principal ||
              principal !== studioPrincipalId() ||
              !frame.current ||
              editing()
            )
              return;
            props.selectWorkspace(page.page, query);
          }}
        />
      )}
    </div>
  ) : null;
}
