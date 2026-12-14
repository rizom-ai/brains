/** @jsxImportSource react */
import { Button, ConfirmDialog, Input, Switch } from "@brains/app-ui-react";
import {
  DISCORD_CONNECTION_PATH,
  discordConnectionViewSchema,
  type DiscordConnectionView,
  type DiscordChange,
  type DiscordOptions,
} from "@brains/contracts/chat";
import { useEffect, useRef, useState, type ReactElement } from "react";
import type { ConnectionId } from "@brains/contracts/owner-connection";
import { ManagedConnection } from "./managed-connection";
import { useStudioApi } from "./studio-api-context";
import {
  accountClass as css,
  accountStyles as styles,
} from "./studio-account.styles";
import { StudioPageHead, studioAccessRequirement } from "./studio-page-head";
import { headStyles } from "./studio-page-head.styles";

const switches = [
  [
    "requireMention",
    "Require a mention",
    "Turn off to reply to ordinary messages in the selected channels.",
  ],
  [
    "allowDMs",
    "Allow direct messages",
    "People can message the bot outside the selected channels.",
  ],
  [
    "useThreads",
    "Reply in threads",
    "Keep follow-ups with the original message.",
  ],
  [
    "captureUrls",
    "Capture links without a mention",
    "The Brain may save links posted in these channels, even when no one asks.",
  ],
] as const;

function DiscordForm({
  view,
  busy,
  run,
}: {
  view: DiscordConnectionView;
  busy: boolean;
  run(input: DiscordChange): void;
}): ReactElement {
  const token = useRef<HTMLInputElement>(null);
  const connected = view.options !== null;
  const [confirm, setConfirm] = useState(false);
  const [options, setOptions] = useState<DiscordOptions>(
    view.options ?? {
      allowedChannels: [],
      requireMention: true,
      allowDMs: false,
      useThreads: true,
      captureUrls: false,
    },
  );
  const editable = view.management === "owner";
  if (editable && !window.isSecureContext)
    return (
      <p className={css("", styles.intro)}>
        Open Studio over HTTPS or on localhost to manage the bot securely.
      </p>
    );
  if (!editable && !connected)
    return (
      <p className={css("", styles.intro)}>
        {view.management === "missing-key"
          ? "Ask the operator to configure the Brain encryption key before connecting a bot."
          : view.management === "operator"
            ? "The operator manages Discord for this Brain."
            : "Discord settings are unavailable. Ask the operator to check the encryption key and connection state."}
      </p>
    );
  return (
    <>
      {!connected && (
        <p className={css("", styles.intro)}>
          Create a bot in the{" "}
          <a
            className={css("", styles.portal)}
            href="https://discord.com/developers/applications"
            target="_blank"
            rel="noreferrer"
          >
            Discord Developer Portal
          </a>
          , enable Message Content Intent and invite it to your server. Give it
          access to read history, send messages and create and reply in threads.
        </p>
      )}
      <form
        method="post"
        className={css("", styles.form)}
        onSubmit={(event) => {
          event.preventDefault();
          if (busy || !editable) return;
          const fields = new FormData(event.currentTarget);
          const botToken = token.current?.value.trim();
          const allowedChannels = String(fields.get("channels") ?? "")
            .split(/[,\s]+/)
            .filter(Boolean);
          const submit =
            event.nativeEvent instanceof SubmitEvent
              ? event.nativeEvent.submitter
              : null;
          run({
            action: submit?.getAttribute("value") === "test" ? "test" : "save",
            revision: view.revision,
            options: { ...options, allowedChannels },
            ...(botToken ? { botToken } : {}),
          });
        }}
      >
        {editable && (
          <label className={css("", styles.field)} htmlFor="discord-token">
            <span className={css("", styles.formLabel)}>Bot token</span>
            <Input
              type="password"
              ref={token}
              id="discord-token"
              autoComplete="off"
              required={!connected}
              disabled={busy}
              placeholder={
                connected
                  ? "Leave blank to keep the current token"
                  : "Paste the token from Discord"
              }
            />
          </label>
        )}
        <label className={css("", styles.field)} htmlFor="discord-channels">
          <span className={css("", styles.formLabel)}>Channel IDs</span>
          <Input
            id="discord-channels"
            name="channels"
            defaultValue={options.allowedChannels.join(", ")}
            placeholder={
              editable
                ? "One or more text channel IDs"
                : "All accessible channels"
            }
            disabled={!editable || busy}
            required
          />
          {editable && (
            <span className={css("", styles.rowDetail)}>
              Enable Developer Mode in Discord, then right-click a channel and
              choose Copy Channel ID. Separate up to 20 IDs with commas.
            </span>
          )}
        </label>
        <div className={css("", styles.rows)}>
          {switches.map(([key, title, help]) => (
            <label
              key={key}
              htmlFor={`discord-${key}`}
              className={css("", styles.row)}
            >
              <span className={css("", styles.rowWhat)}>
                <span className={css("", styles.rowName)}>{title}</span>
                <span className={css("", styles.rowDetail)}>{help}</span>
              </span>
              <Switch
                id={`discord-${key}`}
                className={css("", styles.fixedControl)}
                checked={options[key]}
                disabled={
                  !editable ||
                  busy ||
                  (key === "captureUrls" && !options.requireMention)
                }
                onCheckedChange={(checked) =>
                  setOptions((prev) => ({
                    ...prev,
                    [key]: checked,
                    ...(key === "requireMention" && !checked
                      ? { captureUrls: false }
                      : {}),
                  }))
                }
              />
            </label>
          ))}
        </div>
        <p className={css("", styles.rowDetail)}>
          Shared spaces can record messages even when replies require a mention.
          Your Brain’s permissions and memory settings still apply.
        </p>
        {editable && (
          <div className={css("", styles.actions)}>
            <Button type="submit" value="save" disabled={busy}>
              {connected ? "Save changes" : "Connect Discord"}
            </Button>
            <Button
              type="submit"
              value="test"
              variant="outline"
              disabled={busy}
            >
              Test connection
            </Button>
            {connected && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  run({
                    action: view.paused ? "resume" : "pause",
                    revision: view.revision,
                  })
                }
              >
                {view.paused ? "Resume" : "Pause"}
              </Button>
            )}
            {connected && (
              <Button
                type="button"
                variant="link"
                xstyle={styles.quietDanger}
                disabled={busy}
                onClick={() => setConfirm(true)}
              >
                Disconnect
              </Button>
            )}
          </div>
        )}
      </form>
      {confirm && (
        <ConfirmDialog
          titleId="disconnect-discord"
          title="Disconnect Discord?"
          mark="!"
          cancelLabel="Cancel"
          confirmLabel="Disconnect"
          confirmVariant="danger"
          pending={busy}
          onCancel={() => setConfirm(false)}
          onConfirm={() => {
            setConfirm(false);
            run({ action: "disconnect", revision: view.revision });
          }}
        >
          <p>
            This stops the listener and removes the saved token. Existing
            content stays. Revoke the bot token in Discord if it should no
            longer work.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}

function DiscordSection({ single }: { single: boolean }): ReactElement {
  const api = useStudioApi();
  const [view, setView] = useState<DiscordConnectionView>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void api
      .fetch(DISCORD_CONNECTION_PATH, {
        signal: controller.signal,
        cache: "no-store",
      })
      .then(async (response) => {
        const value = discordConnectionViewSchema.parse(await response.json());
        if (!controller.signal.aborted) setView(value);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError(true);
          setMessage("Could not read connections. Reload to try again.");
        }
      });
    return (): void => controller.abort();
  }, [api]);
  async function run(input: DiscordChange): Promise<void> {
    setBusy(true);
    setError(false);
    setMessage(
      input.action === "disconnect" ? "Disconnecting…" : "Checking Discord…",
    );
    try {
      const response = await api.fetch(DISCORD_CONNECTION_PATH, {
        method: "POST",
        redirect: "error",
        mode: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const body: unknown = await response.json();
      if (!response.ok) {
        setError(true);
        setMessage(
          body &&
            typeof body === "object" &&
            "error" in body &&
            typeof body.error === "string"
            ? body.error
            : "Could not apply settings. Reload and try again.",
        );
        return;
      }
      const result = discordConnectionViewSchema.parse(body);
      setView(result);
      setMessage(
        input.action === "disconnect"
          ? "Discord disconnected."
          : input.action === "pause"
            ? "Paused. The saved bot and channel settings are retained."
            : input.action === "resume"
              ? "Discord listener started. Check replies in Discord."
              : input.action === "test"
                ? `Verified ${result.verifiedApplication} and channel access. Nothing was sent or saved.`
                : `Saved ${result.verifiedApplication}. Mention the bot in Discord to check replies.`,
      );
    } catch {
      // A failed request or malformed response doesn't tell us whether the token was saved. Never echo request details or retry the write.
      setError(true);
      setMessage(
        "Could not confirm the change. Reload to check the connection.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details open={single} className={css("", styles.rows)}>
      <summary className={css("", styles.disclosure)}>
        Discord{" "}
        <span className={css("", view?.listening ? styles.here : styles.role)}>
          {!view
            ? error
              ? "Unavailable"
              : "Loading…"
            : view.paused
              ? "Paused"
              : view.listening
                ? "Listener started"
                : view.options
                  ? "Stopped"
                  : "Not connected"}
        </span>
      </summary>
      <div className={css("", styles.connectionBody)}>
        {view && (
          <p className={css("", styles.intro)}>
            {view.management === "operator"
              ? "Managed by the operator"
              : "Shared bot"}
            {view.applicationId && ` · ${view.applicationId}`}
          </p>
        )}
        {view && (
          <DiscordForm
            key={view.revision}
            view={view}
            busy={busy}
            run={(input) => void run(input)}
          />
        )}
        <p
          role="status"
          className={css("", styles.feedback, error && styles.feedbackError)}
        >
          {message}
        </p>
      </div>
    </details>
  );
}

export default function StudioConnections({
  ids = ["discord"],
}: {
  ids?: readonly (ConnectionId | "discord")[];
}): ReactElement {
  return (
    <div className={css("", styles.connectionPage, headStyles.inset)}>
      <StudioPageHead
        model={{
          access: studioAccessRequirement("admin"),
          title: "Connections",
          totals: [],
        }}
        intro="Shared by this Brain. Manage your personal sign-ins in Account."
      />
      {ids.map((id) =>
        id === "discord" ? (
          <DiscordSection key={id} single={ids.length === 1} />
        ) : (
          <ManagedConnection id={id} key={id} />
        ),
      )}
    </div>
  );
}
