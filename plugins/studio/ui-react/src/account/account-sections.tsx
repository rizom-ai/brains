/** @jsxImportSource react */
import { Button, Input, NativeSelect, Switch } from "@brains/app-ui-react";
import { applyClimateChoice, useClimateChoice } from "../studio-climate";
import type {
  AuthAccountPasskey,
  AuthAccountPluginSettingsField,
  AuthAccountPluginSettingsForm,
  AuthAccountSnapshot,
} from "@brains/contracts";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { studioWorkspacePath } from "../../../src/studio-paths";
import { workspaceUrlHref } from "../workspace-url-query";
import {
  accountClass,
  accountStyles as accountLayout,
} from "../studio-account.styles";
import { typographyStyles } from "../studio-typography.styles";
import { useStudioInstall } from "../studio-install";
import { AccountPush } from "./account-push";
import { capitalize } from "@brains/utils/string-utils";
import {
  accountDate,
  accountSessionRow,
  channelName,
  initials,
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
  props: AccountSectionProps & { title: string; studioPath: string },
): ReactElement {
  const { account, actions, title, studioPath } = props;
  const role = account.role;
  const profileHref = account.profileEntityId
    ? studioEntityHref(studioPath, account.profileEntityId)
    : undefined;
  const changed = actions.displayName.trim() !== account.displayName;
  return (
    <AccountSection id="account-profile" title="Profile">
      <div className={accountClass("account-identity", accountLayout.who)}>
        <span
          className={accountClass("account-avatar", accountLayout.avatar)}
          aria-hidden="true"
        >
          {initials(title)}
        </span>
        <span>
          <span
            className={accountClass(
              "people-detail-name",
              accountLayout.name,
              typographyStyles.secondaryDisplay,
            )}
          >
            {title}
          </span>
          <span
            data-account-role={role}
            className={accountClass("account-role", accountLayout.role)}
          >
            {capitalize(role)}
          </span>
        </span>
      </div>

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
              maxLength={200}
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
    </AccountSection>
  );
}

export function AccountPreferencesSection({
  account,
  studioPath,
}: {
  account: AuthAccountSnapshot;
  studioPath: string;
}): ReactElement {
  const install = useStudioInstall();
  const climate = useClimateChoice();
  return (
    <AccountSection id="account-preferences" title="Preferences">
      <AccountRow
        name="Studio theme"
        detail="Applies to Studio and Dashboard on this device only."
        action={
          <NativeSelect
            aria-label="Studio theme"
            value={climate}
            xstyle={accountLayout.textInput}
            onChange={(event) => {
              const value = event.currentTarget.value;
              if (
                value === "system" ||
                value === "paper" ||
                value === "instrument"
              )
                applyClimateChoice(value);
            }}
          >
            <option value="system">System</option>
            <option value="paper">Light</option>
            <option value="instrument">Dark</option>
          </NativeSelect>
        }
      />
      {install === "ios" ? (
        <AccountNote>
          To open Studio as an app, tap Share, then Add to Home Screen.
        </AccountNote>
      ) : install ? (
        <AccountRow
          name="Install Studio"
          detail="Open Studio in its own window. A connection is required."
          action={
            <Button type="button" variant="outline" onClick={install}>
              Install
            </Button>
          }
        />
      ) : null}
      {account.role !== "public" && <AccountPush studioPath={studioPath} />}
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
  props: Pick<AccountSectionProps, "account">,
): ReactElement {
  const channels = props.account.connectedChannels;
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

/** Passkeys and browser sessions, and ending them. */
export function AccountSignInSection(props: AccountSectionProps): ReactElement {
  const { account, actions } = props;
  const { busy } = actions;
  return (
    <AccountSection id="account-sign-in" title="Sign-in">
      <AccountDetailSection title="Passkeys">
        <AccountRows>
          {account.passkeys.map((passkey) => (
            <PasskeyRow
              key={passkey.id}
              passkey={passkey}
              removable={account.passkeys.length > 1}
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
          Keep at least one passkey: the last one can&apos;t be removed.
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
