/** @jsxImportSource react */
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@brains/app-ui-react";
import { useEffect, useRef, type ReactElement } from "react";
import { studioRootAttribute, studioShortcut } from "./ui-utils";
import { STUDIO_OVERVIEW_WORKSPACE_ID } from "../../src/overview-constants";
import { DropdownMenu as MenuPrimitive } from "radix-ui";
import { openStudioAsk, openStudioPalette } from "./palette-events";
import { useStudioCanAsk } from "./studio-ask-availability";
import {
  applyClimateChoice,
  useClimate,
  useClimateChoice,
  type ClimateChoice,
} from "./studio-climate";
import { STUDIO_ACCOUNT_WORKSPACE_ID } from "../../src/account-workspace";
import { studioWorkspacePath } from "../../src/studio-paths";
import { getStudioRouterBasePath } from "./studio-router";
import { chromeStyles as chrome } from "./studio-chrome.styles";
import {
  navigationClassName as navClass,
  navigationStyles as nav,
} from "./studio-navigation.styles";
import {
  deriveNavigationModel,
  navigationPageHref,
  openNavigationPage,
  type NavigationModel,
  type NavigationProps,
} from "./studio-navigation-model";
import { StudioNavigationDrawer } from "./studio-navigation-drawer";
import { pageParts, StudioPageMenu } from "./studio-page-parts";
import { isPlainLinkClick } from "./link-click";
import { useNavigationTree } from "./use-navigation-tree";
import { studioDocumentTitle } from "./studio-document-title";
import { clearUnsentMarks } from "./chat-marks-unsent";
import { clearDrafts } from "./draft-store";
import { clearTabPlaces } from "./tab-places";
import { usePhoneBar } from "./phone-bar";
import { StudioNoticeLines } from "./studio-notices";
import { StudioPhoneIcon } from "./studio-phone-icon";
import { usePhoneLayout } from "./use-phone-layout";
import { ACCOUNT_PANELS } from "./account/account-panels";
import { workspaceUrlHref } from "./workspace-url-query";
import { useStudioInstall } from "./studio-install";

function clearBrowserDrafts(principalId: string): void {
  clearTabPlaces(principalId);
  clearUnsentMarks(getStudioRouterBasePath(), principalId);
  try {
    clearDrafts(window.localStorage, principalId);
  } catch {
    // Blocked storage keeps no drafts to clear.
  }
}

function rootAttribute(name: string, fallback: string): string {
  return studioRootAttribute(name) ?? fallback;
}

function initial(displayName: string): string {
  return displayName.trim().slice(0, 1).toUpperCase();
}

function roleLabel(role: string): string {
  return role ? `${role.charAt(0).toUpperCase()}${role.slice(1)}` : role;
}

function navigate(href: string): void {
  window.location.assign(href);
}

/** The public pages are another place; Studio stays open behind them. */
function openInNewTab(href: string): void {
  window.open(href, "_blank", "noopener");
}

const APPEARANCE: ReadonlyArray<{ value: ClimateChoice; label: string }> = [
  { value: "paper", label: "Light" },
  { value: "system", label: "Auto" },
  { value: "instrument", label: "Dark" },
];

/** The brain's name as the dashboard sets it: its last word set apart. */
function BrandText(props: { name: string }): ReactElement {
  const name = props.name.trim();
  const split = name.lastIndexOf(" ");
  if (split <= 0) return <>{name}</>;
  return (
    <>
      {name.slice(0, split)}{" "}
      <em className={navClass("", chrome.brainAccent)}>
        {name.slice(split + 1)}
      </em>
    </>
  );
}

function Icon(props: {
  children: ReactElement | ReactElement[];
}): ReactElement {
  return (
    <svg
      className={navClass("", chrome.icon)}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      {props.children}
    </svg>
  );
}

const SearchIcon = (): ReactElement => (
  <Icon>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </Icon>
);
const SunIcon = (): ReactElement => (
  <Icon>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </Icon>
);
const MoonIcon = (): ReactElement => (
  <Icon>
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
  </Icon>
);
const PersonIcon = (): ReactElement => (
  <Icon>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </Icon>
);
const GlobeIcon = (): ReactElement => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
  </Icon>
);
const ChartIcon = (): ReactElement => (
  <Icon>
    <path d="M4 19V9M10 19V5M16 19v-7M22 19H2" />
  </Icon>
);
const SignOutIcon = (): ReactElement => (
  <Icon>
    <path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11" />
  </Icon>
);

export interface StudioChromeNavigation extends NavigationProps {
  /** Where the sidebar's fold control is drawn. */
  toggleRef?: (node: HTMLSpanElement | null) => void;
}

/** One step of the path to the open page. */
interface Crumb {
  readonly label: string;
  readonly href?: string | undefined;
  readonly open?: (() => void) | undefined;
}

/**
 * Where you are, as a path: the section, the page it lists, and the open
 * entry. Each step above the open page leads back to it.
 */
function pathCrumbs(
  props: StudioChromeProps,
  model: NavigationModel | undefined,
): Crumb[] {
  const { contextLabel, pageTitle, navigation } = props;
  const place = model?.place;
  const link = (
    page: Parameters<typeof openNavigationPage>[0],
    label: string,
  ): Crumb => ({
    label,
    href: navigationPageHref(getStudioRouterBasePath(), page),
    ...(navigation && { open: () => openNavigationPage(page, navigation) }),
  });
  const parts = pageParts(place ?? null);
  const page = parts.length > 0 ? place?.item?.label : undefined;
  const title = pageTitle && pageTitle !== contextLabel ? pageTitle : undefined;
  // The list an open entry came from, where the menu knows its page.
  const context: Crumb =
    title && place?.page.label === contextLabel
      ? link(place.page, contextLabel)
      : { label: page ?? contextLabel };
  const crumbs: Crumb[] = [];
  if (place && place.section.landing.key !== place.page.key)
    crumbs.push(link(place.section.landing, place.section.label));
  // A thing's settings, and what lies inside its entries, are under it.
  if (
    place?.item &&
    parts.length === 0 &&
    place.item.label !== contextLabel &&
    (place.item.key !== place.page.key ||
      navigation?.types.some(
        ({ entityType, containedIn }) =>
          entityType === navigation.active && containedIn !== undefined,
      ))
  )
    crumbs.push(link(place.item, place.item.label));
  crumbs.push(context);
  if (title) crumbs.push({ label: title });
  return crumbs;
}

export function StudioChrome(props: StudioChromeProps): ReactElement {
  return (
    <>
      <TopBar {...props} />
      <StudioNoticeLines />
    </>
  );
}

interface StudioChromeProps {
  contextLabel: string;
  /** The open page's own name, such as an entry's title, ahead of its context. */
  pageTitle?: string | undefined;
  navigation?: StudioChromeNavigation | undefined;
  /** Whether Ask is offered; by default, whether this brain has chat. */
  canAsk?: boolean | undefined;
}

function TopBar(props: StudioChromeProps): ReactElement {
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
  const logoutForm = useRef<HTMLFormElement>(null);
  const sessionHref = rootAttribute(
    "data-studio-session-href",
    `/logout?return_to=${encodeURIComponent(studioPath)}`,
  );
  const siteHref = rootAttribute("data-studio-site-href", "");
  const dashboardHref = rootAttribute(
    "data-studio-dashboard-href",
    "/dashboard",
  );
  const accountHref = studioWorkspacePath(
    studioPath,
    STUDIO_ACCOUNT_WORKSPACE_ID,
  );

  const { navigation } = props;
  const model = navigation && deriveNavigationModel(navigation);
  const tree = useNavigationTree({
    currentArea: model?.place?.section.id ?? null,
    current: model?.current ?? null,
  });
  const install = useStudioInstall();
  const hasApps = Boolean(
    install ??
    (rootAttribute("data-studio-mcp-url", "") ||
      rootAttribute("data-studio-dav-url", "")),
  );
  const accountPanels = [
    ACCOUNT_PANELS.security,
    ACCOUNT_PANELS.identities,
    ...(hasApps ? [ACCOUNT_PANELS.apps] : []),
  ];
  const openAccount = (section?: string): void => {
    const query = section ? { section } : undefined;
    if (navigation?.onSelectWorkspace)
      navigation.onSelectWorkspace(STUDIO_ACCOUNT_WORKSPACE_ID, query);
    else navigate(workspaceUrlHref(accountHref, query ?? {}));
  };
  const phone = usePhoneLayout();
  const accountCurrent =
    navigation?.activeWorkspace === STUDIO_ACCOUNT_WORKSPACE_ID;
  // On a phone the open page puts its way back, name and action here.
  const bar = usePhoneBar();
  const focused = bar?.mode === "focused";
  const storeCanAsk = useStudioCanAsk();
  const canAsk = props.canAsk ?? storeCanAsk;
  const climate = useClimate();
  const climateChoice = useClimateChoice();
  const crumbs = pathCrumbs(props, model);
  const current = crumbs.length - 1;

  return (
    <header
      className={navClass(
        "studio-chrome",
        chrome.header,
        focused && chrome.focused,
      )}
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
      {navigation && model && (
        <div
          className={navClass(
            "studio-chrome-menu",
            bar?.back === undefined ? chrome.menuHost : chrome.menuHostTablet,
          )}
        >
          <StudioNavigationDrawer
            model={model}
            tree={tree}
            navigation={navigation}
            brandName={brandName}
          />
        </div>
      )}
      {/* The brain, named once, heads the sidebar's column. */}
      <a
        className={navClass(
          "studio-chrome-brand",
          chrome.brand,
          navigation !== undefined && chrome.railOnly,
        )}
        href={studioPath}
        aria-label={`${brandName} Studio`}
      >
        <span
          className={navClass("studio-chrome-mark", chrome.mark)}
          aria-hidden="true"
        >
          {brandName.slice(0, 1).toUpperCase()}
        </span>
        <span className={navClass("studio-chrome-brain", chrome.brainName)}>
          <BrandText name={brandName} />
        </span>
      </a>

      <div
        className={navClass(
          "studio-chrome-location",
          chrome.location,
          bar?.back !== undefined && chrome.barFromStart,
        )}
        data-studio-phone-bar=""
      >
        {props.navigation?.toggleRef && (
          <span
            ref={props.navigation.toggleRef}
            className={navClass("", nav.toggleHost)}
          />
        )}
        {bar?.back && (
          <button
            type="button"
            className={navClass("studio-chrome-back", chrome.back)}
            aria-label={`Back to ${bar.back.label}`}
            onClick={bar.back.onBack}
          >
            <StudioPhoneIcon name="back" />
          </button>
        )}
        {bar?.title &&
          (bar.note ? (
            <div className={navClass("", chrome.titled)}>
              <h1
                className={navClass(
                  "studio-chrome-page",
                  chrome.pageTitle,
                  Boolean(bar.back) && chrome.detailTitle,
                )}
                title={bar.title}
              >
                {bar.title}
              </h1>
              <button
                type="button"
                className={navClass("studio-phone-note", chrome.titleNote)}
                onClick={bar.note.onOpen}
              >
                {bar.note.text}
              </button>
            </div>
          ) : (
            <h1
              className={navClass(
                "studio-chrome-page",
                chrome.pageTitle,
                Boolean(bar.back) && chrome.detailTitle,
              )}
              title={bar.title}
            >
              {bar.editTitle ? (
                <button
                  className={navClass("", chrome.editTitle)}
                  type="button"
                  aria-label={`Edit title: ${bar.title}`}
                  onClick={bar.editTitle}
                >
                  {bar.title}
                </button>
              ) : (
                bar.title
              )}
            </h1>
          ))}
        <nav
          className={navClass(
            "studio-chrome-location-text",
            chrome.crumbs,
            bar?.title !== undefined && chrome.crumbsGone,
          )}
          aria-label="You are here"
        >
          {crumbs.map(({ label, href, open }, index) => {
            const isCurrent = index === current;
            // Where the row is narrow, one step back is kept.
            const ancestor = index < current - 1 || (!isCurrent && !open);
            return (
              <span
                key={`${index}:${label}`}
                className={navClass(
                  "",
                  chrome.crumbItem,
                  ancestor && chrome.ancestor,
                )}
              >
                {index > 0 && (
                  <span
                    className={navClass(
                      "",
                      chrome.crumbSeparator,
                      index < current && chrome.ancestor,
                    )}
                    aria-hidden="true"
                  >
                    ›
                  </span>
                )}
                {isCurrent || !open ? (
                  <span
                    className={navClass(
                      "",
                      isCurrent ? chrome.crumbCurrent : chrome.crumb,
                    )}
                    data-studio-crumb=""
                    aria-current={isCurrent ? "page" : undefined}
                  >
                    {label}
                  </span>
                ) : (
                  <a
                    href={href}
                    className={navClass("", chrome.crumb, chrome.crumbLink)}
                    data-studio-crumb=""
                    onClick={(event) => {
                      if (!isPlainLinkClick(event)) return;
                      event.preventDefault();
                      open();
                    }}
                  >
                    {label}
                  </a>
                )}
              </span>
            );
          })}
        </nav>
        {navigation && model && !props.pageTitle && (
          <StudioPageMenu place={model.place} navigation={navigation} />
        )}
      </div>

      {/* On phones the page action takes Ask's place. Search still offers Ask. */}
      <div
        className={navClass(
          "studio-chrome-capsule",
          chrome.capsule,
          Boolean(bar?.mode) && chrome.phoneGone,
        )}
      >
        <button
          className={navClass(
            "command-chip studio-chrome-command",
            chrome.search,
          )}
          type="button"
          aria-label="Search or run a command"
          aria-keyshortcuts="Control+k Meta+k"
          data-studio-search=""
          onClick={openStudioPalette}
        >
          <span className={navClass("", chrome.phoneGone)}>
            <SearchIcon />
          </span>
          <span className={navClass("", chrome.phoneOnly)}>
            <StudioPhoneIcon name="search" />
          </span>
          <span className={navClass("", chrome.searchHint)}>
            Search
            <span className={navClass("", chrome.searchSuffix)}>
              {canAsk ? ", open, or ask" : " or open"}
            </span>
          </span>
          <kbd className={navClass("", chrome.key)}>{studioShortcut("K")}</kbd>
        </button>
        {canAsk && (
          <button
            type="button"
            className={navClass(
              "studio-chrome-ask",
              chrome.ask,
              Boolean(bar?.action) && chrome.phoneGone,
            )}
            data-studio-ask=""
            data-studio-ask-toggle="top"
            onClick={openStudioAsk}
          >
            <span className={navClass("", chrome.primaryFace)}>
              {navigation?.activeWorkspace === STUDIO_OVERVIEW_WORKSPACE_ID
                ? "New chat"
                : "Ask"}
            </span>
          </button>
        )}
      </div>

      <div className={navClass("studio-chrome-tools", chrome.tools)}>
        {bar?.action && (
          <div
            className={navClass(
              "studio-chrome-phone-action",
              chrome.phoneAction,
              !focused && chrome.primarySpacing,
            )}
            data-studio-phone-action=""
            data-operator-action-popover=""
          >
            {bar.action}
          </div>
        )}
        <div
          className={navClass("studio-chrome-climate", chrome.climate)}
          role="group"
          aria-label="Light and dark"
        >
          <button
            type="button"
            className={navClass(
              "",
              chrome.climateOption,
              climate === "paper" && chrome.climateOn,
            )}
            aria-label="Light"
            aria-pressed={climate === "paper"}
            title="Light"
            onClick={() => applyClimateChoice("paper")}
          >
            <SunIcon />
          </button>
          <button
            type="button"
            className={navClass(
              "",
              chrome.climateOption,
              climate === "instrument" && chrome.climateOn,
            )}
            aria-label="Dark"
            aria-pressed={climate === "instrument"}
            title="Dark"
            onClick={() => applyClimateChoice("instrument")}
          >
            <MoonIcon />
          </button>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className={navClass(
                "studio-chrome-identity",
                chrome.identity,
                focused && chrome.identityGone,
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
                {initial(displayName)}
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className={navClass("studio-chrome-identity-menu", chrome.menu)}
            align="end"
            sideOffset={8}
            collisionPadding={8}
          >
            <DropdownMenuLabel
              className={navClass("studio-chrome-identity-label", chrome.who)}
            >
              <span
                className={navClass("", chrome.whoBadge)}
                aria-hidden="true"
              >
                {initial(displayName)}
              </span>
              <span className={navClass("", chrome.whoText)}>
                <strong className={navClass("", chrome.name)}>
                  {displayName}
                </strong>
                <span className={navClass("", chrome.role)}>
                  {roleLabel(role)} · {brandName}
                </span>
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                // From one of its parts this leads back to the whole.
                const section = new URLSearchParams(window.location.search).has(
                  "section",
                );
                if (!accountCurrent || section) openAccount();
              }}
            >
              <PersonIcon />
              Account
              <span className={navClass("", chrome.arrow)} aria-hidden="true">
                →
              </span>
            </DropdownMenuItem>
            {accountPanels.map((panel) => (
              <DropdownMenuItem
                key={panel.query}
                onSelect={() => openAccount(panel.query)}
              >
                <StudioPhoneIcon name={panel.icon} size={17} />
                {panel.label}
              </DropdownMenuItem>
            ))}
            {/* Where the page's own action takes Search out of the bar. */}
            {phone && bar?.mode && (
              <DropdownMenuItem onSelect={openStudioPalette}>
                <SearchIcon />
                Search and commands
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <div className={navClass("", chrome.appearance)}>
              <span className={navClass("", chrome.appearanceLabel)}>
                <MoonIcon />
                Appearance
              </span>
              <MenuPrimitive.RadioGroup
                className={navClass("", chrome.appearanceChoices)}
                value={climateChoice}
                onValueChange={(value) => {
                  if (
                    value === "paper" ||
                    value === "instrument" ||
                    value === "system"
                  )
                    applyClimateChoice(value);
                }}
                aria-label="Appearance"
              >
                {APPEARANCE.map((option) => (
                  <MenuPrimitive.RadioItem
                    key={option.value}
                    value={option.value}
                    className={navClass(
                      "",
                      chrome.appearanceChoice,
                      climateChoice === option.value && chrome.appearanceOn,
                    )}
                    // Choosing keeps the menu open, to see the change.
                    onSelect={(event) => event.preventDefault()}
                  >
                    {option.label}
                  </MenuPrimitive.RadioItem>
                ))}
              </MenuPrimitive.RadioGroup>
            </div>
            <DropdownMenuSeparator />
            {siteHref && (
              <DropdownMenuItem onSelect={() => openInNewTab(siteHref)}>
                <GlobeIcon />
                Public site
                <span className={navClass("", chrome.arrow, chrome.newTab)}>
                  new tab ↗
                </span>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => openInNewTab(dashboardHref)}>
              <ChartIcon />
              Public dashboard
              <span className={navClass("", chrome.arrow, chrome.newTab)}>
                new tab ↗
              </span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                // Drafts and marks kept in this browser leave with the person.
                if (principalId) clearBrowserDrafts(principalId);
                logoutForm.current?.requestSubmit();
              }}
            >
              <SignOutIcon />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <form ref={logoutForm} method="post" action={sessionHref} hidden />
      </div>
    </header>
  );
}
