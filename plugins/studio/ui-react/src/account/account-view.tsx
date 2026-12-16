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
import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { AccountClient } from "./account-api";
import {
  AccountIdentitiesSection,
  AccountProfileSection,
  AccountSettingsSection,
  AccountSignInSection,
} from "./account-sections";
import { AccountAiToolsSection } from "./account-ai-tools";
import { AccountDriveSection } from "./account-drive";
import type { DriveConnect } from "./drive-connect";
import { useAccountActions } from "./use-account-actions";
import { useStudioApi } from "../studio-api-context";
import { usePhoneLayout } from "../use-phone-layout";
import { StudioPageHead, studioAccessRequirement } from "../studio-page-head";

export interface AccountBootstrap {
  displayName: string;
  role: AuthAccountRole;
  routePath: string;
  studioPath: string;
  /** This brain's MCP address, present when the person can connect AI tools. */
  mcpUrl?: string | undefined;
  /** This brain's WebDAV address, present when the person can mount it. */
  davUrl?: string | undefined;
  /** Section to open at, from the `section` query parameter. */
  initialSection?: string | undefined;
  /** Obsidian asked to connect to this brain: the page opens at Drive. */
  connect?: DriveConnect | undefined;
}

const INTRO =
  "Your name, how you sign in, and where the brain knows you from. Only you see this page.";

/** A section of the page, as the index names it. */
interface AccountSectionEntry {
  /** The section's anchor. */
  id: string;
  /** The `section` query value that opens the page at it. */
  query: string;
  label: string;
  /** The short label for the tablet's row of links. */
  short: string;
}

function accountSections(
  account: AuthAccountSnapshot,
  bootstrap: AccountBootstrap,
): AccountSectionEntry[] {
  return [
    {
      id: "account-profile",
      query: "profile",
      label: "Profile",
      short: "Profile",
    },
    {
      id: "account-sign-in",
      query: "security",
      label: "Sign-in",
      short: "Sign-in",
    },
    {
      id: "account-identities",
      query: "identities",
      label: "Linked identities",
      short: "Identities",
    },
    ...account.pluginSettings.map((settings, index) => ({
      id: `account-settings-${settings.id}`,
      // The old Personal settings tab opens at the first form.
      query: index === 0 ? "settings" : `settings-${settings.id}`,
      label: settings.title,
      short: settings.title,
    })),
    ...(bootstrap.mcpUrl
      ? [
          {
            id: "account-ai-tools",
            query: STUDIO_AI_TOOLS_SECTION,
            label: "AI tools",
            short: "AI tools",
          },
        ]
      : []),
    ...(bootstrap.davUrl
      ? [
          {
            id: "account-drive",
            query: STUDIO_DRIVE_SECTION,
            label: "Drive",
            short: "Drive",
          },
        ]
      : []),
  ];
}

/** The section a link asked to open at, when the page has it. */
function openingSection(
  sections: readonly AccountSectionEntry[],
  bootstrap: AccountBootstrap,
): string | undefined {
  const query = bootstrap.connect
    ? STUDIO_DRIVE_SECTION
    : bootstrap.initialSection;
  return sections.find((section) => section.query === query)?.id;
}

/** The first section opens the page from its top, head and all. */
function jumpTo(id: string): void {
  const target =
    id === "account-profile"
      ? document.querySelector(".account-page")
      : document.getElementById(id);
  target?.scrollIntoView({ block: "start" });
}

/** What a person does to move through the page themselves. */
const READER_MOVES = ["wheel", "touchstart", "keydown"] as const;

/**
 * Which section is being read: the first one in the top part of the view.
 * A section jumped to stays marked until the reader moves on themselves, so
 * a short last section the page cannot scroll to the top still reads as the
 * one asked for. Without IntersectionObserver the first section stays marked.
 */
function useSectionInView(
  ids: readonly string[],
  initial: string | undefined,
): [string | undefined, (id: string) => void] {
  const [inView, setInView] = useState(initial);
  const pinned = useRef(initial !== undefined);
  const key = ids.join(" ");
  const phone = usePhoneLayout();
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || ids.length === 0) return;
    const visible = new Map<string, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          visible.set(entry.target.id, entry.isIntersecting);
        const first = ids.find((id) => visible.get(id) === true);
        if (first && !pinned.current) setInView(first);
      },
      { rootMargin: phone ? "-104px 0px -24px 0px" : "0px 0px -55% 0px" },
    );
    for (const id of ids) {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    }
    const unpin = (): void => {
      pinned.current = false;
    };
    for (const move of READER_MOVES)
      window.addEventListener(move, unpin, { passive: true });
    return (): void => {
      observer.disconnect();
      for (const move of READER_MOVES) window.removeEventListener(move, unpin);
    };
    // The ids are read through their joined key.
  }, [key, phone]);
  const jumpedTo = (id: string): void => {
    pinned.current = true;
    setInView(id);
  };
  return [inView ?? ids[0], jumpedTo];
}

function SectionLinks(props: {
  sections: readonly AccountSectionEntry[];
  current: string | undefined;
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
          {props.sections.map((section) => (
            <option key={section.id} value={section.id}>
              {section.label}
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
      {props.sections.map((section) => {
        const current = section.id === props.current;
        return (
          <a
            key={section.id}
            href={`#${section.id}`}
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
              event.preventDefault();
              props.onJump(section.id);
            }}
          >
            {props.phone ? section.short : section.label}
          </a>
        );
      })}
    </nav>
  );
}

export interface AccountAppProps {
  bootstrap: AccountBootstrap;
  initialAccount?: AuthAccountSnapshot;
  /** Defaults to a client on the provided Studio transport. */
  client?: AccountClient | undefined;
}

export function AccountApp({
  bootstrap,
  initialAccount,
  client: providedClient,
}: AccountAppProps): React.ReactElement {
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
  const sections = current ? accountSections(current, bootstrap) : [];
  const opening = openingSection(sections, bootstrap);
  const [inView, setInView] = useSectionInView(
    sections.map((section) => section.id),
    opening,
  );
  const jump = (id: string): void => {
    setInView(id);
    jumpTo(id);
  };
  // A link that named a section opens the page there, once it has loaded.
  const loaded = current !== undefined;
  useEffect(() => {
    if (loaded && opening) jumpTo(opening);
    // Only on arrival: later changes to the account keep the reader's place.
  }, [loaded]);
  const title = current?.displayName ?? bootstrap.displayName;

  return (
    <>
      <div className={accountClass("account-page", accountLayout.page)}>
        {current ? (
          <SectionLinks sections={sections} current={inView} onJump={jump} />
        ) : null}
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
            intro={INTRO}
          />
          {current ? (
            <SectionLinks
              sections={sections}
              current={inView}
              onJump={jump}
              phone
            />
          ) : null}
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
              <AccountProfileSection
                account={current}
                actions={actions}
                title={title}
                studioPath={bootstrap.studioPath}
              />
              <AccountSignInSection account={current} actions={actions} />
              <AccountIdentitiesSection account={current} />
              {current.pluginSettings.map((settings) => (
                <AccountSettingsSection
                  key={settings.id}
                  id={`account-settings-${settings.id}`}
                  settings={settings}
                  actions={actions}
                />
              ))}
              {bootstrap.mcpUrl ? (
                <AccountAiToolsSection mcpUrl={bootstrap.mcpUrl} />
              ) : null}
              {bootstrap.davUrl ? (
                <AccountDriveSection
                  davUrl={bootstrap.davUrl}
                  account={current}
                  actions={actions}
                  connect={bootstrap.connect}
                />
              ) : null}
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
          <p>{confirmation.message}</p>
        </ConfirmDialog>
      )}
    </>
  );
}
