import { stepped } from "@brains/utils/state-machine";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AUTH_ACCOUNT_MUTATION_ACTIONS,
  type AuthAccountAppPasswordSecret,
  type AuthAccountLinkedBrain,
  type AuthAccountMutation,
  type AuthAppPasswordAccess,
  type AuthAccountPluginSettingsForm,
  type AuthAccountSnapshot,
} from "@brains/contracts";
import { getErrorMessage } from "@brains/utils/error";
import {
  accountActivityMachine,
  type AccountActivity,
  type AccountConfirmation,
} from "./account-activity";
import type { AccountClient } from "./account-api";
import { settingsFormValues, settingsNoun } from "./account-settings";

interface ConfirmedMutationCopy {
  title: string;
  message: string;
  confirmLabel: string;
  pending: string;
  complete: string;
}

/** The copy for each account change that asks before it runs. */
const CONFIRMED_MUTATIONS = {
  revokePasskey: {
    title: "Remove this passkey?",
    message: "You will not be able to sign in with it again.",
    confirmLabel: "Remove passkey",
    pending: "Removing passkey…",
    complete: "Passkey removed.",
  },
  revokeSession: {
    title: "End this browser session?",
    message: "That browser will need a passkey to sign in again.",
    confirmLabel: "End session",
    pending: "Ending session…",
    complete: "Session ended.",
  },
  revokeAppPassword: {
    title: "Revoke this app password?",
    message:
      "Anything mounted with it stops working at once. Its password cannot be recovered.",
    confirmLabel: "Revoke app password",
    pending: "Revoking app password…",
    complete: "App password revoked.",
  },
  forgetSignInApproval: {
    title: "Ask again next time?",
    message:
      "That brain will need your approval here the next time you sign in to it through this brain.",
    confirmLabel: "Remove approval",
    pending: "Removing approval…",
    complete: "Approval removed.",
  },
  revokeOtherSessions: {
    title: "End every other browser session?",
    message: "Your current browser will remain signed in.",
    confirmLabel: "End other sessions",
    pending: "Ending other sessions…",
    complete: "Other sessions ended.",
  },
} satisfies Record<string, ConfirmedMutationCopy>;

function messageOf(error: unknown): string {
  return getErrorMessage(error, "Account request failed");
}

export interface AccountActionsInput {
  client: AccountClient;
  initialAccount: AuthAccountSnapshot | undefined;
  initialDisplayName: string;
  /** Where to come back to after signing out everywhere. */
  routePath: string;
  /** Sends the browser to another brain; the page's location by default. */
  navigate?: (url: string) => void;
}

export interface AccountActions {
  account: AuthAccountSnapshot | undefined;
  retryLoad: () => void;
  displayName: string;
  setDisplayName: (value: string) => void;
  status: string;
  error: boolean;
  busy: boolean;
  confirmation: AccountConfirmation | null;
  cancelConfirmation: () => void;
  confirm: () => void;
  saveName: () => void;
  addPasskey: () => void;
  /** Resolves true once the passkey carries its new name. */
  renamePasskey: (credentialId: string, name: string) => Promise<boolean>;
  revokePasskey: (credentialId: string) => void;
  revokeSession: (sessionId: string) => void;
  revokeOtherSessions: () => void;
  revokeAllSessions: () => void;
  saveSettings: (
    settings: AuthAccountPluginSettingsForm,
    formData: FormData,
  ) => void;
  removeSettings: (settings: AuthAccountPluginSettingsForm) => void;
  /** The app password just created: the only time its password is known. */
  createdAppPassword: AuthAccountAppPasswordSecret | null;
  /** Resolves true once it is created. */
  createAppPassword: (
    label: string,
    access: AuthAppPasswordAccess,
  ) => Promise<boolean>;
  dismissCreatedAppPassword: () => void;
  revokeAppPassword: (appPasswordId: string) => void;
  /** Sends the person to the brain at this domain to link it. */
  linkBrain: (domain: string) => void;
  /** Removes a linked brain, which signs the person out everywhere. */
  removeLinkedBrain: (brain: AuthAccountLinkedBrain) => void;
  forgetSignInApproval: (clientId: string) => void;
}

/**
 * The signed-in account and every change the Account page can make to it.
 * Each change reports its progress in one status line; destructive ones ask
 * first through a single pending confirmation.
 */
export function useAccountActions(input: AccountActionsInput): AccountActions {
  const { client, initialAccount } = input;
  const navigate =
    input.navigate ?? ((url: string): void => globalThis.location.assign(url));
  const [account, setAccount] = useState(initialAccount);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [displayName, setDisplayName] = useState(
    initialAccount?.displayName ?? input.initialDisplayName,
  );
  const [activity, setActivity] = useState<AccountActivity>({
    kind: "resting",
    status: { message: "", failed: false },
  });
  const move = useCallback(
    (
      step: Parameters<typeof accountActivityMachine.next>[1],
      next: (current: AccountActivity) => AccountActivity,
    ): void =>
      setActivity((current) =>
        stepped(accountActivityMachine, current, step, next(current)),
      ),
    [],
  );
  const setConfirmation = (confirmation: AccountConfirmation): void =>
    move("ask", ({ status }) => ({ kind: "confirming", status, confirmation }));
  // Known before the page renders again, so a second press starts nothing.
  const changing = useRef(false);
  const [createdAppPassword, setCreatedAppPassword] =
    useState<AuthAccountAppPasswordSecret | null>(null);

  useEffect(() => {
    if (initialAccount) return;
    let cancelled = false;
    client
      .fetchAccount()
      .then((next) => {
        if (cancelled) return;
        setAccount(next);
        setDisplayName(next.displayName);
      })
      .catch((nextError: unknown) => {
        if (cancelled) return;
        move("report", () => ({
          kind: "resting",
          status: { message: messageOf(nextError), failed: true },
        }));
      });
    return (): void => {
      cancelled = true;
    };
  }, [client, initialAccount, loadAttempt]);

  const run = useCallback(
    async (
      pending: string,
      complete: string,
      action: () => Promise<AuthAccountSnapshot | undefined>,
    ): Promise<boolean> => {
      if (changing.current) return false;
      changing.current = true;
      const end = (message: string, failed: boolean): void => {
        changing.current = false;
        move("end", () => ({ kind: "resting", status: { message, failed } }));
      };
      move("start", () => ({
        kind: "changing",
        status: { message: pending, failed: false },
      }));
      try {
        const next = await action();
        if (next) {
          setAccount(next);
          setDisplayName(next.displayName);
        }
        end(complete, false);
        return true;
      } catch (nextError) {
        // Every failure is the person's to read: the status line says what
        // went wrong, and false tells a caller such as Rename to stay open.
        end(messageOf(nextError), true);
        return false;
      }
    },
    [],
  );

  const mutate = async (
    mutation: AuthAccountMutation,
  ): Promise<AuthAccountSnapshot | undefined> =>
    (await client.mutateAccount(mutation)).account;

  /**
   * A change that ends this session too: the page leaves for the login
   * instead of showing an account it can no longer read.
   */
  const signOut = (
    pending: string,
    complete: string,
    mutation: AuthAccountMutation,
  ): void => {
    void run(pending, complete, async () => {
      await client.mutateAccount(mutation);
      navigate(`/login?return_to=${encodeURIComponent(input.routePath)}`);
      return undefined;
    });
  };

  const confirmMutation = (
    copy: ConfirmedMutationCopy,
    mutation: AuthAccountMutation,
  ): void =>
    setConfirmation({
      title: copy.title,
      message: copy.message,
      confirmLabel: copy.confirmLabel,
      action: () => {
        void run(copy.pending, copy.complete, () => mutate(mutation));
      },
    });

  return {
    account,
    retryLoad: (): void => {
      move("report", () => ({
        kind: "resting",
        status: { message: "", failed: false },
      }));
      setLoadAttempt((n) => n + 1);
    },
    displayName,
    setDisplayName,
    status: activity.status.message,
    error: activity.status.failed,
    busy: activity.kind === "changing",
    confirmation: activity.kind === "confirming" ? activity.confirmation : null,
    cancelConfirmation: () =>
      move("cancel", ({ status }) => ({ kind: "resting", status })),
    confirm: (): void => {
      if (activity.kind === "confirming") activity.confirmation.action();
    },
    saveName: (): void => {
      void run("Saving…", "Display name updated.", () =>
        mutate({
          action: AUTH_ACCOUNT_MUTATION_ACTIONS.updateDisplayName,
          confirmation: AUTH_ACCOUNT_MUTATION_ACTIONS.updateDisplayName,
          displayName,
        }),
      );
    },
    addPasskey: (): void => {
      void run("Waiting for your authenticator…", "Passkey added.", () =>
        client.registerPasskey(),
      );
    },
    renamePasskey: (credentialId, name) =>
      run("Renaming passkey…", "Passkey renamed.", () =>
        mutate({
          action: AUTH_ACCOUNT_MUTATION_ACTIONS.renamePasskey,
          confirmation: AUTH_ACCOUNT_MUTATION_ACTIONS.renamePasskey,
          credentialId,
          name,
        }),
      ),
    revokePasskey: (credentialId) =>
      confirmMutation(CONFIRMED_MUTATIONS.revokePasskey, {
        action: AUTH_ACCOUNT_MUTATION_ACTIONS.revokePasskey,
        confirmation: AUTH_ACCOUNT_MUTATION_ACTIONS.revokePasskey,
        credentialId,
      }),
    revokeSession: (sessionId) =>
      confirmMutation(CONFIRMED_MUTATIONS.revokeSession, {
        action: AUTH_ACCOUNT_MUTATION_ACTIONS.revokeSession,
        confirmation: AUTH_ACCOUNT_MUTATION_ACTIONS.revokeSession,
        sessionId,
      }),
    revokeOtherSessions: () =>
      confirmMutation(CONFIRMED_MUTATIONS.revokeOtherSessions, {
        action: AUTH_ACCOUNT_MUTATION_ACTIONS.revokeOtherSessions,
        confirmation: AUTH_ACCOUNT_MUTATION_ACTIONS.revokeOtherSessions,
      }),
    revokeAllSessions: () =>
      setConfirmation({
        title: "Sign out everywhere?",
        message:
          "This ends every session, including this one. You will need your passkey to return.",
        confirmLabel: "Sign out everywhere",
        action: () =>
          signOut("Signing out everywhere…", "Signed out.", {
            action: AUTH_ACCOUNT_MUTATION_ACTIONS.revokeAllSessions,
            confirmation: AUTH_ACCOUNT_MUTATION_ACTIONS.revokeAllSessions,
          }),
      }),
    saveSettings: (settings, formData): void => {
      const values = settingsFormValues(settings.fields, formData);
      void run(`Saving ${settings.title}…`, `${settings.title} updated.`, () =>
        client.mutatePluginSettings({
          action: "save",
          definitionId: settings.id,
          values,
        }),
      );
    },
    createdAppPassword,
    createAppPassword: (label, access) =>
      run("Creating app password…", "App password created.", async () => {
        const created = await client.mutateAccount({
          action: AUTH_ACCOUNT_MUTATION_ACTIONS.createAppPassword,
          confirmation: AUTH_ACCOUNT_MUTATION_ACTIONS.createAppPassword,
          label,
          // Read-only is the default; only the wider access is named.
          ...(access === "write" ? { access } : {}),
        });
        setCreatedAppPassword(created.appPassword ?? null);
        return created.account;
      }),
    dismissCreatedAppPassword: () => setCreatedAppPassword(null),
    linkBrain: (domain): void => {
      void run("Finding your brain…", "Opening your brain…", async () => {
        navigate(await client.startBrainLink(domain, input.routePath));
        return undefined;
      });
    },
    removeLinkedBrain: (brain) =>
      setConfirmation({
        title: `Remove ${brain.host}?`,
        message:
          "You will no longer sign in to this brain through it. This signs you out everywhere, including here, ends your Claude connections and app passwords, and unlinks the Matrix account that came with it.",
        confirmLabel: "Remove brain",
        action: () =>
          signOut("Removing brain…", "Brain removed.", {
            action: AUTH_ACCOUNT_MUTATION_ACTIONS.removeLinkedBrain,
            confirmation: AUTH_ACCOUNT_MUTATION_ACTIONS.removeLinkedBrain,
            linkedBrainId: brain.id,
          }),
      }),
    forgetSignInApproval: (clientId) =>
      confirmMutation(CONFIRMED_MUTATIONS.forgetSignInApproval, {
        action: AUTH_ACCOUNT_MUTATION_ACTIONS.forgetSignInApproval,
        confirmation: AUTH_ACCOUNT_MUTATION_ACTIONS.forgetSignInApproval,
        clientId,
      }),
    revokeAppPassword: (appPasswordId) =>
      confirmMutation(CONFIRMED_MUTATIONS.revokeAppPassword, {
        action: AUTH_ACCOUNT_MUTATION_ACTIONS.revokeAppPassword,
        confirmation: AUTH_ACCOUNT_MUTATION_ACTIONS.revokeAppPassword,
        appPasswordId,
      }),
    // The brain stops using what it was given; nothing outside it changes.
    removeSettings: (settings) =>
      setConfirmation({
        title: `Disconnect your ${settingsNoun(settings.title)}?`,
        message:
          "The brain stops reading it. Nothing outside the brain is touched.",
        confirmLabel: "Disconnect",
        action: () => {
          void run(
            `Disconnecting ${settingsNoun(settings.title)}…`,
            `${settings.title} disconnected.`,
            () =>
              client.mutatePluginSettings({
                action: "delete",
                definitionId: settings.id,
              }),
          );
        },
      }),
  };
}
