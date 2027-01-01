/** @jsxImportSource react */
import { AccountAssistance } from "./account-assistance";
import { Button, Input, Switch } from "@brains/app-ui-react";
import { applyClimateChoice, type ClimateChoice } from "../studio-climate";
import { StudioPhoneIcon } from "../studio-phone-icon";
import {
  personDisplayNameSchema,
  type AuthAccountPasskey,
  type AuthAccountPluginSettingsField,
  type AuthAccountPluginSettingsForm,
  type AuthAccountSnapshot,
} from "@brains/contracts";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { studioWorkspacePath } from "../../../src/studio-paths";
import { workspaceUrlHref } from "../workspace-url-query";
import {
  accountClass,
  accountStyles as accountLayout,
} from "../studio-account.styles";
import type { useStudioInstall } from "../studio-install";
import { capitalize } from "@brains/utils/string-utils";
import {
  accountDate,
  accountSessionRow,
  channelName,
  studioEntityHref,
} from "./account-format";
import {
  AccountButton,
  AccountDetailSection,
  AccountNote,
  AccountRow,
  AccountRows,
  AccountSection,
} from "./account-primitives";
import { settingInputType, settingsNoun } from "./account-settings";
import type { AccountActions } from "./use-account-actions";

interface AccountSectionProps {
  account: AuthAccountSnapshot;
  actions: AccountActions;
}

/** Who you are here: name, role, and who changes the role. */
export function AccountProfileSection(
  props: AccountSectionProps & { studioPath: string },
): ReactElement {
  const { account, actions, studioPath } = props;
  const role = account.role;
  const profileHref = account.profileEntityId
    ? studioEntityHref(studioPath, account.profileEntityId)
    : undefined;
  const changed = actions.displayName.trim() !== account.displayName;
  return (
    <AccountSection id="account-profile" title="Profile">
      {account.profileEntityId ? (
        <>
          <p
            className={accountClass(
              "account-profile-note",
              accountLayout.intro,
            )}
          >
            Managed by the Anchor profile — your account name follows the
            published profile.
          </p>
          {profileHref ? (
            <Button asChild variant="link">
              <a href={profileHref}>Edit Anchor Profile →</a>
            </Button>
          ) : null}
        </>
      ) : (
        <form
          className={accountClass("name-form", accountLayout.field)}
          onSubmit={(event) => {
            event.preventDefault();
            actions.saveName();
          }}
        >
          <label
            className={accountClass("", accountLayout.formLabel)}
            htmlFor="display-name"
          >
            Your name
          </label>
          <div className={accountClass("", accountLayout.inline)}>
            <Input
              id="display-name"
              xstyle={accountLayout.textInput}
              maxLength={personDisplayNameSchema.maxLength ?? undefined}
              autoComplete="name"
              required
              value={actions.displayName}
              onChange={(event) => actions.setDisplayName(event.target.value)}
            />
            <AccountButton
              type="submit"
              tone={changed ? "primary" : undefined}
              disabled={actions.busy}
            >
              Save name
            </AccountButton>
          </div>
        </form>
      )}

      <AccountNote>
        Your role sets what you can do here. Admins change roles in People.
        {role === "admin" ? (
          <>
            {" "}
            <Button asChild variant="link" xstyle={accountLayout.roleLink}>
              <a
                href={workspaceUrlHref(
                  studioWorkspacePath(studioPath, "admin:administration"),
                  { tab: "people" },
                )}
              >
                Open People →
              </a>
            </Button>
          </>
        ) : null}
      </AccountNote>
      {role !== "public" && (
        <div className={accountClass("", accountLayout.apart)}>
          <AccountAssistance />
        </div>
      )}
    </AccountSection>
  );
}

export const themeLabels = {
  system: "System",
  paper: "Light",
  instrument: "Dark",
} as const;

export function AccountAppearance({
  climate,
}: {
  climate: ClimateChoice;
}): ReactElement {
  return (
    <AccountSection
      id="account-appearance"
      title="Appearance"
      intro="Choose a theme for Studio and Dashboard on this device. System follows your device settings."
    >
      <div
        role="group"
        aria-label="Studio theme"
        className={accountClass("", accountLayout.themes)}
      >
        {(["system", "paper", "instrument"] as const).map((choice) => (
          <button
            key={choice}
            type="button"
            aria-pressed={choice === climate}
            className={accountClass(
              "",
              accountLayout.theme,
              choice === climate && accountLayout.selected,
            )}
            onClick={() => applyClimateChoice(choice)}
          >
            <StudioPhoneIcon name={choice} />
            {themeLabels[choice]}
          </button>
        ))}
      </div>
    </AccountSection>
  );
}

export function AccountInstall({
  install,
}: {
  install: NonNullable<ReturnType<typeof useStudioInstall>>;
}): ReactElement {
  return (
    <AccountSection
      id="account-install"
      title={install === "ios" ? "Home Screen" : "Install Studio"}
    >
      {install === "ios" ? (
        <AccountNote>
          To open Studio as an app, tap Share, then Add to Home Screen.
        </AccountNote>
      ) : (
        <AccountRow
          name="On this device"
          detail="Open Studio in its own window. A connection is required."
          action={
            <Button type="button" variant="outline" onClick={install}>
              Install
            </Button>
          }
        />
      )}
    </AccountSection>
  );
}

function MailIcon(): ReactElement {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}

function ChatIcon(): ReactElement {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
    </svg>
  );
}

/** The channel identities this brain recognizes as you; an admin links them. */
export function AccountIdentitiesSection(
  props: Pick<AccountSectionProps, "account"> & {
    /** The Account section where a person links their own Matrix accounts. */
    matrixSection?: string | undefined;
  },
): ReactElement {
  const channels = props.account.connectedChannels;
  const matrix =
    props.matrixSection && channels.some((channel) => channel.type === "matrix")
      ? props.matrixSection
      : undefined;
  return (
    <AccountSection id="account-identities" title="Linked identities">
      {channels.length === 0 ? (
        <p className={accountClass("people-empty", accountLayout.empty)}>
          No linked identities.
        </p>
      ) : (
        <AccountRows>
          {channels.map((channel) => (
            <AccountRow
              key={`${channel.type}:${channel.label}`}
              icon={channel.type === "email" ? <MailIcon /> : <ChatIcon />}
              name={channelName(channel.type)}
              detail={`${channel.label} · verified ${accountDate(channel.verifiedAt, true)}`}
            />
          ))}
        </AccountRows>
      )}
      <AccountNote>
        An admin links or unlinks these. Ask one if something is missing or
        wrong.
      </AccountNote>
      {matrix && (
        <AccountNote>
          <a href={`?section=${encodeURIComponent(matrix)}`}>
            Link or unlink your Matrix accounts in Matrix.
          </a>
        </AccountNote>
      )}
    </AccountSection>
  );
}

function defaultSetting(
  field: AuthAccountPluginSettingsField,
): string | number {
  if (field.secret) return "";
  return typeof field.value === "string" || typeof field.value === "number"
    ? field.value
    : "";
}

/**
 * One plugin's settings form. Save fills once a value differs from the saved
 * one; Disconnect stands apart and asks first.
 */
function SettingsForm(props: {
  settings: AuthAccountPluginSettingsForm;
  actions: AccountActions;
}): ReactElement {
  const { settings, actions } = props;
  const noun = settingsNoun(settings.title);
  const [changed, setChanged] = useState<Readonly<Record<string, boolean>>>({});
  const mark = (name: string, differs: boolean): void =>
    setChanged((current) => ({ ...current, [name]: differs }));
  const dirty = Object.values(changed).some(Boolean);
  return (
    <form
      className={accountClass("account-settings-form", accountLayout.form)}
      onSubmit={(event) => {
        event.preventDefault();
        actions.saveSettings(settings, new FormData(event.currentTarget));
      }}
    >
      {settings.fields.map((field) => (
        <label
          key={field.name}
          htmlFor={`setting-${settings.id}-${field.name}`}
          className={accountClass("", accountLayout.field)}
        >
          <span className={accountClass("", accountLayout.formLabel)}>
            {field.label}
          </span>
          {field.control === "checkbox" ? (
            <Switch
              id={`setting-${settings.id}-${field.name}`}
              name={field.name}
              defaultChecked={field.value === true}
              onCheckedChange={(checked) =>
                mark(field.name, checked !== (field.value === true))
              }
            />
          ) : (
            <Input
              id={`setting-${settings.id}-${field.name}`}
              name={field.name}
              type={settingInputType(field)}
              xstyle={accountLayout.textInput}
              required={
                field.required &&
                (!settings.configured || field.secret) &&
                !field.set
              }
              defaultValue={defaultSetting(field)}
              placeholder={
                field.secret && field.set
                  ? "Saved — leave empty to keep"
                  : undefined
              }
              autoComplete="off"
              onChange={(event) =>
                mark(
                  field.name,
                  event.target.value !== String(defaultSetting(field)),
                )
              }
            />
          )}
        </label>
      ))}
      <div className={accountClass("", accountLayout.actions)}>
        <AccountButton
          type="submit"
          tone={dirty ? "primary" : undefined}
          disabled={actions.busy}
        >
          {`Save ${noun}`}
        </AccountButton>
        {settings.configured ? (
          <Button
            variant="link"
            xstyle={accountLayout.quietDanger}
            disabled={actions.busy}
            type="button"
            onClick={() => actions.removeSettings(settings)}
          >
            {`Disconnect ${noun}`}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

/** A plugin's per-account settings, as a section of its own. */
export function AccountSettingsSection(props: {
  id: string;
  settings: AuthAccountPluginSettingsForm;
  actions: AccountActions;
}): ReactElement {
  const { settings } = props;
  return (
    <AccountSection
      id={props.id}
      title={settings.title}
      intro={settings.description}
    >
      <SettingsForm
        key={`${settings.id}:${settings.revision ?? "unset"}`}
        settings={settings}
        actions={props.actions}
      />
    </AccountSection>
  );
}

/**
 * One passkey: the name its owner gave it, or its kind until then. Rename
 * turns the name into a field in place; Enter saves, Escape puts it back,
 * and focus returns to Rename either way.
 */
function PasskeyRow(props: {
  passkey: AuthAccountPasskey;
  removable: boolean;
  actions: AccountActions;
}): ReactElement {
  const { passkey, actions } = props;
  const name =
    passkey.name ??
    (passkey.credentialBackedUp ? "Synced passkey" : "Device passkey");
  const [draft, setDraft] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const renameRef = useRef<HTMLSpanElement>(null);
  const returnFocus = useRef(false);
  const editing = draft !== null;

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    } else if (returnFocus.current) {
      returnFocus.current = false;
      renameRef.current?.querySelector("button")?.focus();
    }
  }, [editing]);

  const close = (): void => {
    returnFocus.current = true;
    setDraft(null);
  };
  const trimmed = draft?.trim() ?? "";

  return (
    <AccountRow
      passkey
      name={name}
      detail={`Added ${accountDate(passkey.createdAt, true)}`}
      nameAction={
        <span ref={renameRef}>
          <Button
            variant="link"
            type="button"
            aria-label={`Rename ${name}`}
            disabled={actions.busy}
            xstyle={accountLayout.rename}
            onClick={() => setDraft(name)}
          >
            Rename
          </Button>
        </span>
      }
      nameEditor={
        editing ? (
          <form
            className={accountClass("", accountLayout.renameForm)}
            onSubmit={(event) => {
              event.preventDefault();
              if (!trimmed) return;
              if (trimmed === name) {
                close();
                return;
              }
              void actions.renamePasskey(passkey.id, trimmed).then((saved) => {
                if (saved) close();
              });
            }}
          >
            <Input
              ref={inputRef}
              data-account-passkey-name=""
              aria-label={`Name for ${name}`}
              maxLength={60}
              spellCheck={false}
              required
              value={draft}
              xstyle={[accountLayout.renameInput, accountLayout.textInput]}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Escape") return;
                event.preventDefault();
                close();
              }}
            />
            <Button
              variant="outline"
              size="sm"
              type="submit"
              disabled={actions.busy || !trimmed}
            >
              Save
            </Button>
            <Button variant="link" type="button" onClick={close}>
              Cancel
            </Button>
          </form>
        ) : undefined
      }
      // While the name is a field, it has the row to itself.
      action={
        props.removable && !editing ? (
          <Button
            variant="outline"
            disabled={actions.busy}
            type="button"
            onClick={() => actions.revokePasskey(passkey.id)}
          >
            Remove
          </Button>
        ) : undefined
      }
    />
  );
}

/** How many passkeys and linked brains let this person in; the last one stays. */
function waysIn(account: AuthAccountSnapshot): number {
  return account.passkeys.length + account.linkedBrains.length;
}

/**
 * The brains this person signs in to this brain through, and linking one:
 * linking sends them to that brain to sign in there and approve.
 */
export function AccountLinkedBrainsSection(
  props: AccountSectionProps,
): ReactElement {
  const { account, actions } = props;
  const [domain, setDomain] = useState("");
  return (
    <AccountSection id="account-linked-brains" title="Linked brains">
      {account.linkedBrains.length === 0 ? (
        <p className={accountClass("people-empty", accountLayout.empty)}>
          No linked brains.
        </p>
      ) : (
        <AccountRows>
          {account.linkedBrains.map((brain) => (
            <AccountRow
              key={brain.id}
              name={brain.host}
              detail={`${brain.label} · linked ${accountDate(brain.linkedAt, true)}`}
              action={
                waysIn(account) > 1 ? (
                  <Button
                    variant="link"
                    xstyle={accountLayout.quietDanger}
                    disabled={actions.busy}
                    type="button"
                    onClick={() => actions.removeLinkedBrain(brain)}
                  >
                    Remove
                  </Button>
                ) : undefined
              }
            />
          ))}
        </AccountRows>
      )}
      <form
        className={accountClass("account-link-brain", accountLayout.form)}
        onSubmit={(event) => {
          event.preventDefault();
          if (domain.trim()) actions.linkBrain(domain.trim());
        }}
      >
        <label
          htmlFor="account-link-brain-domain"
          className={accountClass("", accountLayout.field)}
        >
          <span className={accountClass("", accountLayout.formLabel)}>
            Your brain's domain
          </span>
          <Input
            id="account-link-brain-domain"
            name="domain"
            inputMode="url"
            autoComplete="url"
            placeholder="yourbrain.example"
            xstyle={accountLayout.textInput}
            value={domain}
            onChange={(event) => setDomain(event.target.value)}
          />
        </label>
        <div className={accountClass("", accountLayout.actions)}>
          <AccountButton
            type="submit"
            disabled={actions.busy || !domain.trim()}
          >
            Link a brain
          </AccountButton>
        </div>
      </form>
      <AccountNote>
        Sign in to this brain through a brain you already use: you approve
        there, and need no passkey here. Your Matrix account there is linked
        along with it.
      </AccountNote>
    </AccountSection>
  );
}

/** Other brains this brain signs you in to without asking again. */
export function AccountSignInApprovalsSection(
  props: AccountSectionProps,
): ReactElement | null {
  const { account, actions } = props;
  if (account.signInApprovals.length === 0) return null;
  return (
    <AccountSection
      id="account-sign-in-approvals"
      title="Brains you sign in to"
    >
      <AccountRows>
        {account.signInApprovals.map((approval) => (
          <AccountRow
            key={approval.clientId}
            name={approval.host}
            detail={`approved ${accountDate(approval.approvedAt, true)}`}
            action={
              <Button
                variant="link"
                xstyle={accountLayout.quietDanger}
                disabled={actions.busy}
                type="button"
                onClick={() => actions.forgetSignInApproval(approval.clientId)}
              >
                Remove
              </Button>
            }
          />
        ))}
      </AccountRows>
      <AccountNote>
        This brain signs you in to these without asking. Remove one to be asked
        again.
      </AccountNote>
    </AccountSection>
  );
}

/** Passkeys and browser sessions, and ending them. */
export function AccountSignInSection(props: AccountSectionProps): ReactElement {
  const { account, actions } = props;
  const { busy } = actions;
  return (
    <AccountSection id="account-sign-in" title="Security">
      <AccountDetailSection title="Passkeys">
        <AccountRows>
          {account.passkeys.map((passkey) => (
            <PasskeyRow
              key={passkey.id}
              passkey={passkey}
              removable={waysIn(account) > 1}
              actions={actions}
            />
          ))}
        </AccountRows>
        <div className={accountClass("", accountLayout.actions)}>
          <AccountButton disabled={busy} onClick={actions.addPasskey}>
            Add a passkey
          </AccountButton>
        </div>
        <AccountNote>
          {account.linkedBrains.length > 0
            ? "Keep at least one passkey or linked brain: your last way to sign in can't be removed."
            : "Keep at least one passkey: the last one can't be removed."}
        </AccountNote>
      </AccountDetailSection>

      <AccountDetailSection title="Sessions">
        <AccountRows>
          {account.sessions.map((session) => {
            const row = accountSessionRow(session, {
              current: "This browser",
              unlabeled: "Browser session",
            });
            const signedIn = session.notificationsOnly
              ? "notifications only · signed out"
              : `signed in ${accountDate(session.createdAt)}`;
            return (
              <AccountRow
                key={session.id}
                session
                name={row.name}
                detail={
                  row.device
                    ? `${row.device} · ${signedIn}`
                    : capitalize(signedIn)
                }
                action={
                  session.current ? (
                    <span className={accountClass("", accountLayout.here)}>
                      You&apos;re here
                    </span>
                  ) : (
                    <Button
                      variant="outline"
                      disabled={busy}
                      type="button"
                      onClick={() => actions.revokeSession(session.id)}
                    >
                      End
                    </Button>
                  )
                }
              />
            );
          })}
        </AccountRows>
        <div
          className={accountClass(
            "account-session-actions",
            accountLayout.actions,
          )}
        >
          <AccountButton
            disabled={
              busy || account.sessions.every((session) => session.current)
            }
            onClick={actions.revokeOtherSessions}
          >
            End other sessions
          </AccountButton>
          <AccountButton
            tone="danger"
            disabled={busy}
            onClick={actions.revokeAllSessions}
          >
            Sign out everywhere
          </AccountButton>
        </div>
      </AccountDetailSection>
    </AccountSection>
  );
}
