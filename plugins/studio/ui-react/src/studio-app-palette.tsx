/** @jsxImportSource react */
import type { RouterHistory } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { studioCreatePath } from "../../src/studio-paths";
import type { EntityTypeInfo } from "./api";
import type { OpenPage, OpenRecord } from "./app-view-props";
import type { EditorWorkflowState } from "./editor-workflow";
import { TAKE_PRIMARY_STEP_EVENT } from "./lifecycle-actions";
import { startsInForm } from "./new-entry";
import type { PaletteCommand } from "./palette-model";
import { useStudioApi } from "./studio-api-context";
import { applyClimateChoice } from "./studio-climate";
import { StudioPalette } from "./studio-palette";

// ⌘K: what is open, what can be done, and where to go, on every page.
export function StudioAppPalette(props: {
  history: RouterHistory;
  studioBasePath: string;
  types: EntityTypeInfo[];
  entityType: string | null;
  mode: EditorWorkflowState["mode"];
  openEntryKey: string | null;
  beside: OpenRecord | OpenPage | null;
  askChatPath: string | undefined;
  setAskOpen: (open: boolean) => void;
  askInChat: (text: string) => void;
}): ReactElement {
  const {
    history,
    studioBasePath,
    types,
    entityType,
    mode,
    openEntryKey,
    beside,
    askChatPath,
    setAskOpen,
    askInChat,
  } = props;
  const api = useStudioApi();
  const openType = types.find((type) => type.entityType === entityType);
  const runPaletteCommand = async (command: PaletteCommand): Promise<void> => {
    if (command.kind === "run") {
      // The page's own action, then its page, where its result shows.
      await api.runWorkspaceAction(command.workspaceId, {
        actionId: command.actionId,
        input: {},
      });
      history.push(command.href);
    } else if (command.kind === "ask-entry") setAskOpen(true);
    else if (command.kind === "publish-entry")
      // The open entry publishes through its own confirmation.
      window.dispatchEvent(new CustomEvent(TAKE_PRIMARY_STEP_EVENT));
    else if (command.kind === "ask-brain") askInChat(command.question);
    else if (command.kind === "create")
      history.push(
        studioCreatePath(studioBasePath, command.entityType, command.starter),
      );
    else if (command.kind === "climate")
      applyClimateChoice(
        document.documentElement.getAttribute("data-climate") === "instrument"
          ? "paper"
          : "instrument",
      );
    else if (command.href.startsWith("/")) history.push(command.href);
    else window.location.assign(command.href);
  };
  return (
    <StudioPalette
      types={types.map((type) => ({
        entityType: type.entityType,
        singularLabel: type.singularLabel,
        classification: type.classification,
        isSingleton: type.isSingleton,
        canCreate: startsInForm(type),
        ...(type.starters && { starters: type.starters }),
      }))}
      hasChat={askChatPath !== undefined}
      openEntry={
        mode.kind === "edit" && openType
          ? {
              typeLabel: openType.singularLabel.toLowerCase(),
              canAsk: openType.capabilities.canRead,
              ...(openEntryKey ? { key: openEntryKey } : {}),
              canPublish: openType.capabilities.canPublish,
            }
          : beside && "page" in beside
            ? { typeLabel: "page" }
            : null
      }
      onCommand={runPaletteCommand}
    />
  );
}
