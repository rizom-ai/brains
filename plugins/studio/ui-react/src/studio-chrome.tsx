/** @jsxImportSource react */
import type {
  GroupingNavigation,
  ImagesNavigation,
} from "./grouping-url-query";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@brains/app-ui-react";
import { useEffect, type ReactElement } from "react";
import { openStudioPalette } from "./palette-events";
import { STUDIO_ACCOUNT_WORKSPACE_ID } from "../../src/account-workspace";
import { studioWorkspacePath } from "../../src/studio-paths";
import type { EntityTypeInfo, StudioWorkspaceInfo } from "./api";
import { getStudioRouterBasePath } from "./studio-router";
import { chromeStyles as chrome } from "./studio-chrome.styles";
import { typographyStyles } from "./studio-typography.styles";
import {
  navigationClassName as navClass,
  navigationStyles as nav,
} from "./studio-navigation.styles";
import { studioArea } from "./studio-areas";
import { TypeSwitcher } from "./studio-type-navigation";
import { studioDocumentTitle } from "./studio-document-title";
import { clearDrafts } from "./draft-store";
import { usePhoneBar } from "./phone-bar";

function clearBrowserDrafts(principalId: string): void {
  try {
    clearDrafts(window.localStorage, principalId);
  } catch {
    // Blocked storage keeps no drafts to clear.
  }
}

function rootAttribute(name: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  return (
    document.querySelector("[data-studio-root]")?.getAttribute(name) ?? fallback
  );
}

function initials(displayName: string): string {
  return displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.slice(0, 1).toUpperCase())
    .join("");
}

function navigate(href: string): void {
  window.location.assign(href);
}

export interface StudioChromeNavigation {
  groupings?: GroupingNavigation | undefined;
  images?: ImagesNavigation | undefined;
  types: EntityTypeInfo[];
  workspaces: StudioWorkspaceInfo[];
  activeEntityType: string | null;
  activeWorkspaceId: string | null;
  workspaceBadges: Record<string, number>;
  selectEntityType: (entityType: string) => void;
  selectWorkspace: (workspaceId: string) => void;
  /** An entry is open: it has its own bar and way back, so no tab bar. */
  editing?: boolean | undefined;
}

export function StudioChrome(props: {
  contextLabel: string;
  /** The open page's own name, such as an entry's title, ahead of its context. */
  pageTitle?: string | undefined;
  onContextClick?: (() => void) | undefined;
  navigation?: StudioChromeNavigation | undefined;
}): ReactElement {
  const studioPath = getStudioRouterBasePath();
  const brandName = rootAttribute("data-studio-brand-name", "Brain");
  const displayName = rootAttribute(
    "data-studio-principal-name",
    "Your account",
  );
  const role = rootAttribute("data-studio-principal-role", "trusted");
  const documentTitle = studioDocumentTitle(
    [props.pageTitle, props.contextLabel],
    brandName,
  );
  useEffect(() => {
    document.title = documentTitle;
  }, [documentTitle]);
  const principalId = rootAttribute("data-studio-principal-id", "");
  const sessionHref = rootAttribute(
    "data-studio-session-href",
    `/logout?return_to=${encodeURIComponent(studioPath)}`,
  );
  const dashboardHref = rootAttribute(
    "data-studio-dashboard-href",
    "/dashboard",
  );
  const accountHref = studioWorkspacePath(
    studioPath,
    STUDIO_ACCOUNT_WORKSPACE_ID,
  );

  const area = props.navigation
    ? studioArea(
        props.navigation.types.find(
          (type) => type.entityType === props.navigation?.activeEntityType,
        ) ?? null,
        props.navigation.workspaces.find(
          (workspace) => workspace.id === props.navigation?.activeWorkspaceId,
        ) ?? null,
      )
    : null;
  const accountCurrent =
    props.navigation?.activeWorkspaceId === STUDIO_ACCOUNT_WORKSPACE_ID;
  // On a phone the open page puts its way back, name and action here.
  const bar = usePhoneBar();
  // Where a collection is: its section, then its name ("Brain · Agents").
  // Workspaces such as Administration and Chat are named alone.
  const section =
    area && props.navigation?.activeEntityType
      ? `${area.charAt(0).toUpperCase()}${area.slice(1)}`
      : "";
  const location =
    section && section !== props.contextLabel
      ? `${section} · ${props.contextLabel}`
      : props.contextLabel;

  return (
    <header
      className={navClass("studio-chrome", chrome.header)}
      aria-label="Studio"
    >
      {props.navigation && (
        <Button
          type="button"
          xstyle={chrome.skip}
          variant="outline"
          className="studio-skip-content"
          onClick={() => {
            const content = document.querySelector<HTMLElement>(
              '[data-studio-shell] main, [data-studio-shell] [role="main"]',
            );
            if (content) {
              content.tabIndex = -1;
              content.focus();
            }
          }}
        >
          Skip to content
        </Button>
      )}
      <a
        className={navClass(
          "studio-chrome-brand",
          chrome.brand,
          typographyStyles.eyebrow,
          bar?.back !== undefined && chrome.brandGone,
        )}
        href={studioPath}
        // On a phone only the mark shows, so the link names itself.
        aria-label={`${brandName} Studio`}
      >
        <span
          className={navClass("studio-chrome-mark", chrome.mark)}
          aria-hidden="true"
        >
          {brandName.slice(0, 1).toUpperCase()}
        </span>
        <span className={navClass("studio-chrome-brain", chrome.phoneHidden)}>
          {brandName}
        </span>
        <span
          className={navClass(
            "studio-chrome-slash",
            chrome.slash,
            chrome.phoneHidden,
          )}
          aria-hidden="true"
        >
          /
        </span>
        <strong className={navClass("", chrome.studio, chrome.phoneHidden)}>
          Studio
        </strong>
      </a>

      {props.navigation ? (
        <div
          className={navClass(
            "studio-chrome-mobile-navigation",
            nav.mobileHost,
          )}
        >
          <TypeSwitcher
            renderMode="mobile"
            groupings={props.navigation.groupings}
            images={props.navigation.images}
            types={props.navigation.types}
            active={props.navigation.activeEntityType}
            onSelect={props.navigation.selectEntityType}
            workspaces={props.navigation.workspaces}
            activeWorkspace={props.navigation.activeWorkspaceId}
            workspaceBadges={props.navigation.workspaceBadges}
            onSelectWorkspace={props.navigation.selectWorkspace}
            focus={props.navigation.editing === true}
          />
        </div>
      ) : null}

      <div
        className={navClass(
          "studio-chrome-location",
          chrome.location,
          bar?.back !== undefined && chrome.barFromStart,
        )}
        data-studio-phone-bar=""
      >
        {bar?.back && (
          <button
            type="button"
            className={navClass("studio-chrome-back", chrome.back)}
            aria-label={`Back to ${bar.back.label}`}
            onClick={bar.back.onBack}
          >
            <span aria-hidden="true">‹</span>
          </button>
        )}
        {bar?.title && (
          <h1 className={navClass("studio-chrome-page", chrome.pageTitle)}>
            {bar.title}
          </h1>
        )}
        {props.onContextClick ? (
          <button
            className={navClass(
              "studio-chrome-location-text",
              chrome.locationText,
              bar?.title !== undefined && chrome.phoneGone,
            )}
            type="button"
            onClick={props.onContextClick}
            aria-label={`Back to ${props.contextLabel}`}
          >
            {location}
          </button>
        ) : (
          <strong
            className={navClass(
              "studio-chrome-location-text",
              chrome.locationText,
              bar?.title !== undefined && chrome.phoneGone,
            )}
          >
            {location}
          </strong>
        )}
      </div>

      <div className={navClass("studio-chrome-tools", chrome.tools)}>
        {bar?.action && (
          <div
            className={navClass(
              "studio-chrome-phone-action",
              chrome.phoneAction,
            )}
            data-studio-phone-action=""
            data-operator-action-popover=""
          >
            {bar.action}
          </div>
        )}
        <button
          className={navClass(
            "command-chip studio-chrome-command",
            chrome.command,
          )}
          type="button"
          aria-label="Search or run a command"
          aria-keyshortcuts="Control+k Meta+k"
          onClick={openStudioPalette}
        >
          <span className="command-chip-hint">Search or run a command…</span>
          <kbd className={navClass("", chrome.key)}>⌘K</kbd>
        </button>
        <button
          id="climateToggle"
          className={navClass(
            "climate-chip studio-chrome-climate",
            chrome.climate,
          )}
          type="button"
          aria-label="Toggle climate"
        >
          ◐
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className={navClass(
                "studio-chrome-identity",
                chrome.identity,
                // Under a page with a way back, the bar is the page's alone.
                bar?.back !== undefined && chrome.identityGone,
              )}
              type="button"
              aria-label={`${displayName} account menu`}
              aria-current={accountCurrent ? "page" : undefined}
            >
              <span
                className={navClass(
                  "",
                  chrome.identityBadge,
                  accountCurrent && chrome.identityCurrent,
                )}
              >
                {initials(displayName)}
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className={navClass("studio-chrome-identity-menu", chrome.menu)}
            align="end"
            sideOffset={8}
          >
            <DropdownMenuLabel className="studio-chrome-identity-label">
              <strong className={navClass("", chrome.name)}>
                {displayName}
              </strong>
              <span
                className={navClass("", chrome.role, typographyStyles.eyebrow)}
              >
                {role}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                if (props.navigation) {
                  if (!accountCurrent)
                    props.navigation.selectWorkspace(
                      STUDIO_ACCOUNT_WORKSPACE_ID,
                    );
                } else navigate(accountHref);
              }}
            >
              Account
              <span className={navClass("", chrome.arrow)} aria-hidden="true">
                →
              </span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate(dashboardHref)}>
              View public dashboard
              <span className={navClass("", chrome.arrow)} aria-hidden="true">
                ↗
              </span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                // Drafts kept in this browser leave with the person.
                if (principalId) clearBrowserDrafts(principalId);
                navigate(sessionHref);
              }}
            >
              Sign out
              <span className={navClass("", chrome.arrow)} aria-hidden="true">
                ⇥
              </span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
