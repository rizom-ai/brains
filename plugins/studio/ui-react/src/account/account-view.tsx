/** @jsxImportSource react */
import { headStyles } from "../studio-page-head.styles";
import { ConfirmDialog } from "@brains/app-ui-react";
import {
  accountClass,
  accountStyles as accountLayout,
} from "../studio-account.styles";
import type { AuthAccountRole, AuthAccountSnapshot } from "@brains/contracts";
import {
  STUDIO_AI_TOOLS_SECTION,
  STUDIO_DRIVE_SECTION,
} from "@brains/contracts";
import { useLayoutEffect, useMemo, useState, type ReactElement } from "react";
import { AccountClient } from "./account-api";
import {
  AccountIdentitiesSection,
  AccountPreferencesSection,
  AccountProfileSection,
  AccountSettingsSection,
  AccountSignInSection,
} from "./account-sections";
import { AccountAiToolsSection } from "./account-ai-tools";
import { AccountDriveSection } from "./account-drive";
import { SharedRecords } from "./shared-records";
import type { DriveConnect } from "./drive-connect";
import { useAccountActions } from "./use-account-actions";
import { useStudioApi } from "../studio-api-context";
import { usePhoneLayout } from "../use-phone-layout";
import { StudioPageHead, studioAccessRequirement } from "../studio-page-head";
import { isPlainLinkClick } from "../link-click";

export interface AccountBootstrap {
  displayName: string;
  role: AuthAccountRole;
  routePath: string;
  studioPath: string;
  mcpUrl?: string | undefined;
  davUrl?: string | undefined;
  initialSection?: string | undefined;
  connect?: DriveConnect | undefined;
}

const panels = [
  { id: "account-profile", query: "profile", label: "My profile" },
  { id: "account-shared", query: "shared", label: "Shared with me" },
  { id: "account-sign-in", query: "security", label: "Security" },
  {
    id: "account-identities",
    query: "identities",
    label: "Connected accounts",
  },
  { id: "account-preferences", query: "preferences", label: "Preferences" },
] as const;

/** Keep external handoffs to Drive, AI tools and a particular settings form
 * pointing at the actual section, not merely the top of its panel. */
function openingSection(
  account: AuthAccountSnapshot,
  bootstrap: AccountBootstrap,
): string | undefined {
  const query = bootstrap.connect
    ? STUDIO_DRIVE_SECTION
    : bootstrap.initialSection;
  if (!query) return undefined;
  if (bootstrap.davUrl && query === STUDIO_DRIVE_SECTION)
    return "account-drive";
  if (bootstrap.mcpUrl && query === STUDIO_AI_TOOLS_SECTION)
    return "account-ai-tools";
  const settings =
    query === "settings"
      ? account.pluginSettings[0]
      : account.pluginSettings.find((item) => query === `settings-${item.id}`);
  return settings
    ? `account-settings-${settings.id}`
    : panels.find((panel) => panel.query === query)?.id;
}

function SectionLinks(props: {
  current: string;
  onJump: (id: string) => void;
  phone?: boolean;
}): ReactElement {
  const phone = usePhoneLayout();
  if (props.phone && phone)
    return (
      <label className={accountClass("", accountLayout.jump)}>
        Section
        <select
          aria-label="Account section"
          data-account-jump=""
          className={accountClass("", accountLayout.picker)}
          value={props.current}
          onChange={(event) => props.onJump(event.currentTarget.value)}
        >
          {panels.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
    );
  return (
    <nav
      aria-label="Account sections"
      className={accountClass(
        props.phone ? "account-pills" : "account-index",
        props.phone ? accountLayout.pills : accountLayout.index,
      )}
      {...(props.phone
        ? { "data-account-pills": "" }
        : { "data-account-index": "" })}
    >
      {panels.map(({ id, label, query }) => {
        const current = id === props.current;
        return (
          <a
            key={id}
            href={`?section=${query}`}
            aria-controls={id}
            aria-current={current ? "true" : undefined}
            className={accountClass(
              "",
              props.phone ? accountLayout.pill : accountLayout.indexLink,
              current &&
                (props.phone
                  ? accountLayout.pillCurrent
                  : accountLayout.indexLinkCurrent),
            )}
            onClick={(event) => {
              if (!isPlainLinkClick(event)) return;
              event.preventDefault();
              props.onJump(id);
            }}
          >
            {label}
          </a>
        );
      })}
    </nav>
  );
}

export interface AccountAppProps {
  bootstrap: AccountBootstrap;
  initialAccount?: AuthAccountSnapshot;
  client?: AccountClient | undefined;
}

export function AccountApp({
  bootstrap,
  initialAccount,
  client: providedClient,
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
  const { account: current, status, error, busy, confirmation } = actions;
  const [choice, setChoice] = useState<string>();
  const target = choice ?? (current && openingSection(current, bootstrap));
  const selected = !target
    ? "account-profile"
    : panels.some((panel) => panel.id === target)
      ? target
      : "account-identities";
  useLayoutEffect(() => {
    if (!target) return;
    const section =
      target === "account-profile"
        ? document.querySelector(".account-page")
        : document.getElementById(target);
    section?.scrollIntoView({ block: "start" });
  }, [target]);
  return (
    <>
      <div className={accountClass("account-page", accountLayout.page)}>
        {current && <SectionLinks current={selected} onJump={setChoice} />}
        <div
          className={accountClass(
            "account-column",
            accountLayout.column,
            headStyles.inset,
          )}
        >
          <StudioPageHead
            model={{
              access: studioAccessRequirement("public"),
              title: "Your account",
              totals: [],
            }}
            barTitle="Account"
            intro="Your profile, security and personal connections. Only you see this page."
          />
          {current && (
            <SectionLinks current={selected} onJump={setChoice} phone />
          )}
          <p
            className={accountClass(
              `account-status${error ? " is-error" : ""}`,
              accountLayout.feedback,
              error && accountLayout.feedbackError,
            )}
            role="status"
            aria-live="polite"
          >
            {status}
          </p>
          {!current ? (
            <p
              className={accountClass("account-loading", accountLayout.loading)}
            >
              Reading your account…
            </p>
          ) : (
            <div className="account-sections">
              {/* Keep forms mounted so a section switch never loses unsubmitted inputs. */}
              <div hidden={selected !== "account-profile"}>
                <AccountProfileSection
                  account={current}
                  actions={actions}
                  title={current.displayName}
                  studioPath={bootstrap.studioPath}
                />
              </div>
              <SharedRecords hidden={selected !== "account-shared"} />
              <div hidden={selected !== "account-sign-in"}>
                <AccountSignInSection account={current} actions={actions} />
              </div>
              <div hidden={selected !== "account-identities"}>
                <AccountIdentitiesSection account={current} />
                {current.pluginSettings.map((settings) => (
                  <AccountSettingsSection
                    key={settings.id}
                    id={`account-settings-${settings.id}`}
                    settings={settings}
                    actions={actions}
                  />
                ))}
                {bootstrap.mcpUrl && (
                  <AccountAiToolsSection mcpUrl={bootstrap.mcpUrl} />
                )}
                {bootstrap.davUrl && (
                  <AccountDriveSection
                    davUrl={bootstrap.davUrl}
                    account={current}
                    actions={actions}
                    connect={bootstrap.connect}
                  />
                )}
              </div>
              <div hidden={selected !== "account-preferences"}>
                <AccountPreferencesSection
                  account={current}
                  studioPath={bootstrap.studioPath}
                />
              </div>
            </div>
          )}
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
