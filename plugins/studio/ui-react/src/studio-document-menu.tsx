/** @jsxImportSource react */
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Button,
} from "@brains/app-ui-react";
import * as stylex from "@stylexjs/stylex";
import type { ReactElement } from "react";
import { editorContentStyles as content } from "./studio-editor-content.styles";
import type { StudioAppViewProps } from "./app-view-props";
import { derivePipeline, PipelineStations } from "./editor-status";
import { openStudioPalette } from "./palette-events";
import { StudioPhoneIcon } from "./studio-phone-icon";
import { chromeStyles } from "./studio-chrome.styles";

/** Actions on the open entry that are not its save, beside that save. */
export function StudioDocumentMenu(props: {
  /** The quiet way to the plain Markdown, and back; where there is a body. */
  view?: { label: string; onToggle: () => void } | undefined;
  onDelete?: (() => void) | undefined;
  card?: { label: string; open?: () => void } | undefined;
  draft?: { label: string; open?: () => void } | undefined;
  openSource?: (() => void) | undefined;
  /** The phone bar makes room for the title by moving global actions here. */
  onAccount?: () => void;
}): ReactElement {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="More document actions"
          data-document-menu-trigger=""
          xstyle={props.onAccount && chromeStyles.phoneTool}
        >
          {props.onAccount ? <StudioPhoneIcon name="more" /> : "•••"}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        onFocusOutside={(event) => {
          // Touch WebKit focuses the trigger after opening on pointerdown.
          // That focus belongs to this menu, not a request to dismiss it.
          const trigger = event.target;
          if (
            trigger instanceof Element &&
            trigger.hasAttribute("data-document-menu-trigger")
          ) {
            event.preventDefault();
            const menu = trigger.getAttribute("aria-controls");
            if (menu) document.getElementById(menu)?.focus();
          }
        }}
      >
        {props.view && (
          <DropdownMenuItem onSelect={props.view.onToggle}>
            {props.view.label}
          </DropdownMenuItem>
        )}
        {props.card && (
          <DropdownMenuItem
            disabled={!props.card.open}
            onSelect={() => props.card?.open?.()}
          >
            {props.card.label}
          </DropdownMenuItem>
        )}
        {props.draft && (
          <DropdownMenuItem
            disabled={!props.draft.open}
            onSelect={() => props.draft?.open?.()}
          >
            {props.draft.label}
          </DropdownMenuItem>
        )}
        {props.openSource && (
          <DropdownMenuItem onSelect={props.openSource}>
            Open source note
          </DropdownMenuItem>
        )}
        {props.onAccount && (
          <>
            <DropdownMenuItem onSelect={openStudioPalette}>
              Search and commands
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={props.onAccount}>
              Your account
            </DropdownMenuItem>
          </>
        )}
        {(props.view ?? props.onAccount) && props.onDelete && (
          <DropdownMenuSeparator />
        )}
        {props.onDelete && (
          <DropdownMenuItem variant="destructive" onSelect={props.onDelete}>
            Delete entry
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Where the entry stands between the brain, its file and Git: detail kept
 * with its Properties rather than in the footer's one line.
 */
export function StudioSyncDetails(
  props: Pick<StudioAppViewProps, "syncStatus" | "baselineCommit" | "editor">,
): ReactElement | null {
  const { syncStatus } = props;
  if (!syncStatus?.directorySync) return null;
  return (
    <details data-studio-sync-details="">
      {/* Folds read alike: the same summary as Properties. */}
      <summary {...stylex.props(content.summary)}>Sync details</summary>
      <PipelineStations
        view={derivePipeline({
          save: props.editor.save,
          git: syncStatus.git,
          baselineCommit: props.baselineCommit,
        })}
        gitConfigured={syncStatus.git !== null}
      />
    </details>
  );
}
