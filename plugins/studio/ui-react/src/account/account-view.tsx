/** @jsxImportSource react */
import { ConfirmDialog } from "@brains/app-ui-react";
import {
  STUDIO_AI_TOOLS_SECTION,
  STUDIO_DRIVE_SECTION,
  type AuthAccountRole,
  type AuthAccountSnapshot,
} from "@brains/contracts";
import { capitalize } from "@brains/utils/string-utils";
import { useLayoutEffect, useMemo, useRef, type ReactElement } from "react";
import { isPlainLinkClick } from "../link-click";
import {
  accountClass as cx,
  accountStyles as s,
} from "../studio-account.styles";
import { useStudioApi } from "../studio-api-context";
import { useClimateChoice } from "../studio-climate";
import { useStudioInstall } from "../studio-install";
import { StudioPageHead, studioAccessRequirement } from "../studio-page-head";
import { headStyles } from "../studio-page-head.styles";
import { StudioPhoneIcon } from "../studio-phone-icon";
import { StudioStatus } from "../studio-status";
import { typographyStyles } from "../studio-typography.styles";
import { useTabletLayout } from "../use-phone-layout";
import { AccountAiToolsSection } from "./account-ai-tools";
import { AccountClient } from "./account-api";
import { AccountDriveSection } from "./account-drive";
import { channelName, initials } from "./account-format";
import { ACCOUNT_PANELS } from "./account-panels";
import { AccountNote, AccountSection } from "./account-primitives";
import { useAccountPush } from "./account-push";
import {
  AccountAppearance,
  AccountIdentitiesSection,
  AccountInstall,
  AccountProfileSection,
  AccountSettingsSection,
  AccountSignInSection,
  AccountLinkedBrainsSection,
  AccountSignInApprovalsSection,
  themeLabels,
} from "./account-sections";
import type { DriveConnect } from "./drive-connect";
import {
  AccountWorkspaceSectionView,
  accountWorkspaceSectionId,
  type AccountWorkspaceSection,
} from "./account-workspace-section";
import { useAccountActions } from "./use-account-actions";

export interface AccountBootstrap {
  displayName: string;
  role: AuthAccountRole;
  brandName?: string;
  routePath: string;
  studioPath: string;
  mcpUrl?: string | undefined;
  davUrl?: string | undefined;
  initialSection?: string | undefined;
  connect?: DriveConnect | undefined;
  /** Plugins' workspaces placed on the Account, each a section of it. */
  sections?: readonly AccountWorkspaceSection[] | undefined;
  /** The URL's query besides `section`, for the opened placed workspace. */
  sectionQuery?: Readonly<Record<string, string>> | undefined;
}

export interface AccountAppProps {
  bootstrap: AccountBootstrap;
  initialAccount?: AuthAccountSnapshot;
  client?: AccountClient | undefined;
  onSectionChange?: (query: string | undefined, fromIndex: boolean) => void;
}

/** External handoffs open the actual form within the corresponding panel. */
function destination(
  account: AuthAccountSnapshot,
  bootstrap: AccountBootstrap,
): { query: string | undefined; anchor?: string } {
  const query = bootstrap.connect
    ? STUDIO_DRIVE_SECTION
    : bootstrap.initialSection;
  if (bootstrap.davUrl && query === STUDIO_DRIVE_SECTION)
    return { query: "apps", anchor: "account-drive" };
  if (bootstrap.mcpUrl && query === STUDIO_AI_TOOLS_SECTION)
    return { query: "apps", anchor: "account-ai-tools" };
  const settings =
    query === "settings"
      ? account.pluginSettings[0]
      : account.pluginSettings.find((item) => query === `settings-${item.id}`);
  return settings
    ? { query: "identities", anchor: `account-settings-${settings.id}` }
    : { query };
}

export function AccountApp({
  bootstrap,
  initialAccount,
  client: providedClient,
  onSectionChange,
}: AccountAppProps): ReactElement {
  const api = useStudioApi();
  const client = useMemo(
    () => providedClient ?? new AccountClient({ fetch: api.fetch }),
    [providedClient, api],
  );
  const actions = useAccountActions({
    client,
    initialAccount,
    initialDisplayName: bootstrap.displayName,
    routePath: bootstrap.routePath,
  });
  const { account, status, error, busy, confirmation } = actions;
  const compact = useTabletLayout();
  const install = useStudioInstall();
  const climate = useClimateChoice();
  const push = useAccountPush(
    bootstrap.studioPath,
    !!account && account.role !== "public",
  );
  const apps = [
    ...(install
      ? [
          {
            id: "account-install",
            title: install === "ios" ? "Add to Home Screen" : "Install Studio",
          },
        ]
      : []),
    ...(bootstrap.mcpUrl
      ? [{ id: "account-ai-tools", title: "AI tools" }]
      : []),
    ...(bootstrap.davUrl ? [{ id: "account-drive", title: "Drive" }] : []),
  ];
  // What is linked here, by name, each kind once.
  const connected = [
    ...new Set([
      ...(account?.connectedChannels.map(({ type }) => channelName(type)) ??
        []),
      ...(account?.pluginSettings.map((item) => item.title) ?? []),
    ]),
  ];
  const panels = [
    {
      query: "profile",
      id: "account-profile",
      icon: "profile",
      label: "Profile",
      hint: account?.profileEntityId
        ? "Managed by the Anchor profile"
        : "Name and role",
      value: undefined,
    },
    ...(push
      ? [
          {
            query: "notifications",
            id: "account-notifications",
            icon: "notifications",
            label: "Notifications",
            hint: "On this device",
            value: push.summary,
          } as const,
        ]
      : []),
    {
      query: "appearance",
      id: "account-appearance",
      icon: "system",
      label: "Appearance",
      hint: "Studio and Dashboard",
      value: themeLabels[climate],
    },
    {
      ...ACCOUNT_PANELS.security,
      id: "account-sign-in",
      hint: "Passkeys, sessions, brains",
      value: undefined,
    },
    {
      ...ACCOUNT_PANELS.identities,
      id: "account-identities",
      hint: connected.length ? connected.join(" · ") : "None linked yet",
      value: undefined,
    },
    ...(bootstrap.sections ?? []).map(
      (workspace) =>
        ({
          query: workspace.id,
          id: accountWorkspaceSectionId(workspace.id),
          icon: "apps",
          label: workspace.label,
          hint: "Yours on this brain",
          value: undefined,
        }) as const,
    ),
    ...(apps.length
      ? [
          {
            ...ACCOUNT_PANELS.apps,
            id: "account-apps",
            hint: apps.map((item) => item.title).join(" · "),
            value: undefined,
          } as const,
        ]
      : []),
  ] as const;
  const target = account && destination(account, bootstrap);
  const opened = panels.find((panel) => panel.query === target?.query);
  const selected = opened ?? (compact ? undefined : panels[0]);
  const detail = compact && !!opened;
  const previous = useRef<string>(undefined);
  const anchor = target?.anchor ?? opened?.id;
  useLayoutEffect(() => {
    const last = previous.current;
    previous.current = opened?.id;
    if (!anchor && !last) return;
    const top = target?.anchor
      ? document.getElementById(target.anchor)
      : document.querySelector(".account-page");
    top?.scrollIntoView({ block: "start" });
    if (anchor)
      document
        .getElementById(anchor)
        ?.querySelector("h2")
        ?.focus({ preventScroll: true });
    else
      document
        .querySelector<HTMLElement>(
          `[data-account-index] [aria-controls="${last}"]`,
        )
        ?.focus();
  }, [anchor, opened?.id, target?.anchor]);
  const back = (): void => onSectionChange?.(undefined, false);
  return (
    <>
      <div
        className={cx("account-page account-column", headStyles.inset, s.page)}
      >
        <div className={cx("", s.pageHead)}>
          <StudioPageHead
            model={{
              access: studioAccessRequirement("public"),
              title: "Account",
              totals: [],
            }}
            barTitle="Account"
            {...(detail && { back: { label: "Account", onBack: back } })}
          />
        </div>
        <div className={cx("", s.layout, !compact && s.split)}>
          {account && (
            <div
              className={cx("", !compact && s.rail, detail && s.detailHeader)}
            >
              {detail && (
                <button
                  type="button"
                  aria-label="Back to Account"
                  className={cx("", s.back)}
                  onClick={back}
                >
                  <StudioPhoneIcon name="back" size={16} />
                  Account
                </button>
              )}
              <div
                className={cx(
                  "account-identity",
                  s.who,
                  detail && s.compactWho,
                )}
              >
                <span
                  className={cx(
                    "account-avatar",
                    s.avatar,
                    detail && s.smallAvatar,
                  )}
                  aria-hidden="true"
                >
                  {initials(account.displayName)}
                </span>
                <div>
                  <span
                    className={cx(
                      "people-detail-name",
                      s.name,
                      typographyStyles.secondaryDisplay,
                    )}
                  >
                    {account.displayName}
                  </span>
                  <span
                    className={cx("account-role", s.role)}
                    data-account-role={account.role}
                  >
                    {capitalize(account.role)} ·{" "}
                    {bootstrap.brandName ?? "Brain"}
                  </span>
                </div>
              </div>
              {!detail && (
                <nav
                  aria-label="Account sections"
                  data-account-index=""
                  className={cx(
                    "account-index",
                    s.index,
                    compact && s.compactIndex,
                  )}
                >
                  {panels.map(({ id, query, label, hint, value, icon }) => (
                    <a
                      key={id}
                      href={`?section=${encodeURIComponent(query)}`}
                      aria-controls={id}
                      aria-current={selected?.id === id ? "true" : undefined}
                      className={cx(
                        "",
                        s.indexLink,
                        selected?.id === id && s.selected,
                      )}
                      onClick={(event) => {
                        if (!onSectionChange || !isPlainLinkClick(event))
                          return;
                        event.preventDefault();
                        if (opened?.query !== query || target?.anchor)
                          onSectionChange(query, !opened);
                      }}
                    >
                      <span className={cx("", s.glyph)}>
                        <StudioPhoneIcon name={icon} />
                      </span>
                      <span className={cx("", s.rowWhat)}>
                        <span data-account-label="" className={cx("", s.label)}>
                          {label}
                        </span>
                        <small className={cx("", s.hint)}>{hint}</small>
                      </span>
                      {value && (
                        <span className={cx("", s.value)}>{value}</span>
                      )}
                      {compact && <StudioPhoneIcon name="next" size={14} />}
                    </a>
                  ))}
                </nav>
              )}
            </div>
          )}
          <div className={cx("account-sections", s.panels)}>
            {!account ? (
              <StudioStatus
                tone={error ? "error" : "busy"}
                placement="section"
                onRetry={error ? actions.retryLoad : undefined}
              >
                {error
                  ? `Could not load your account. ${status}`
                  : "Loading your account…"}
              </StudioStatus>
            ) : (
              <>
                <StudioStatus
                  className={cx("account-status", s.feedback)}
                  tone={
                    error ? "error" : busy ? "busy" : status ? "good" : "info"
                  }
                >
                  {status}
                </StudioStatus>
                {/* Keep the same form nodes on every route, including the phone index. */}
                <div hidden={selected?.query !== "profile"}>
                  <AccountProfileSection
                    account={account}
                    actions={actions}
                    studioPath={bootstrap.studioPath}
                  />
                </div>
                {push && (
                  <div hidden={selected?.query !== "notifications"}>
                    <AccountSection
                      id="account-notifications"
                      title="Notifications"
                    >
                      {push.control}
                      <AccountNote>
                        Reminders continue after your session expires. Turn them
                        off or sign out to stop them. On supported devices, the
                        badge clears when you return to Studio.
                      </AccountNote>
                    </AccountSection>
                  </div>
                )}
                <div hidden={selected?.query !== "appearance"}>
                  <AccountAppearance climate={climate} />
                </div>
                <div hidden={selected?.query !== "security"}>
                  <AccountSignInSection account={account} actions={actions} />
                  <AccountLinkedBrainsSection
                    account={account}
                    actions={actions}
                  />
                  <AccountSignInApprovalsSection
                    account={account}
                    actions={actions}
                  />
                </div>
                <div hidden={selected?.query !== "identities"}>
                  <AccountIdentitiesSection
                    account={account}
                    matrixSection={
                      bootstrap.sections?.find(
                        (workspace) => workspace.pluginId === "matrix-server",
                      )?.id
                    }
                  />
                  {account.pluginSettings.map((settings) => (
                    <AccountSettingsSection
                      key={settings.id}
                      id={`account-settings-${settings.id}`}
                      settings={settings}
                      actions={actions}
                    />
                  ))}
                </div>
                {(bootstrap.sections ?? []).map((workspace) =>
                  selected?.query === workspace.id ? (
                    <AccountWorkspaceSectionView
                      key={workspace.id}
                      workspace={workspace}
                      query={bootstrap.sectionQuery ?? {}}
                      studioPath={bootstrap.studioPath}
                    />
                  ) : null,
                )}
                {apps.length > 0 && (
                  <div id="account-apps" hidden={selected?.query !== "apps"}>
                    {apps.length > 1 && (
                      <nav
                        aria-label="Apps & devices"
                        className={cx("", s.shortcuts)}
                      >
                        {apps.map((item) => (
                          <a
                            key={item.id}
                            href={`#${item.id}`}
                            className={cx("", s.portal)}
                            onClick={(event) => {
                              if (!isPlainLinkClick(event)) return;
                              event.preventDefault();
                              const section = document.getElementById(item.id);
                              section?.scrollIntoView({ block: "start" });
                              section
                                ?.querySelector("h2")
                                ?.focus({ preventScroll: true });
                            }}
                          >
                            {item.title}
                          </a>
                        ))}
                      </nav>
                    )}
                    {install && <AccountInstall install={install} />}
                    {bootstrap.mcpUrl && (
                      <AccountAiToolsSection mcpUrl={bootstrap.mcpUrl} />
                    )}
                    {bootstrap.davUrl && (
                      <AccountDriveSection
                        davUrl={bootstrap.davUrl}
                        account={account}
                        actions={actions}
                        connect={bootstrap.connect}
                      />
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      {confirmation && (
        <ConfirmDialog
          mark="!"
          title={confirmation.title}
          titleId="account-confirmation-title"
          cancelLabel="Cancel"
          confirmLabel={confirmation.confirmLabel}
          confirmVariant="danger"
          pending={busy}
          onCancel={actions.cancelConfirmation}
          onConfirm={actions.confirm}
        >
          {confirmation.message}
        </ConfirmDialog>
      )}
    </>
  );
}
