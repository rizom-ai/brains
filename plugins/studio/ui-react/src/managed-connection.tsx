/** @jsxImportSource react */
import { Button, ConfirmDialog, Input, Switch } from "@brains/app-ui-react";
import {
  connectionPath,
  connectionViewSchema,
  type ConnectionChange,
  type ConnectionView,
  type ConnectionId,
} from "@brains/contracts/owner-connection";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { useStudioApi } from "./studio-api-context";
import {
  accountClass as css,
  accountStyles as styles,
} from "./studio-account.styles";

const labels = {
  slack: "Slack",
  matrix: "Matrix",
  mail: "Outgoing email",
  newsletter: "Newsletter",
  publishing: "Publishing schedules",
};
const guidance = {
  slack:
    "Enable Socket Mode and event subscriptions in your Slack app. Use bot and app tokens from the same app. Invite the bot to each channel. Testing checks both tokens and channel membership, not event delivery.",
  matrix:
    "Use the dedicated bot account on the approved homeserver. Join the rooms first. Testing signs in temporarily, checks membership and signs out.",
  mail: "Use a Resend key with domain read and sending access. Testing checks the sender’s domain without sending mail. Pausing also stops new invitations and notifications by email.",
  newsletter:
    "Use a separate newsletter key. Buttondown requires subscriber confirmation. Resend needs a verified sender and segment. Rebuild the site after connecting or pausing to update signup forms.",
  publishing:
    "Controls scheduled publishing, queued publication checks and automatic draft generation. Manual publishing remains available. Pausing keeps queued items. Overdue items may run when you resume.",
};
const states = {
  empty: "Not connected",
  saved: "Saved",
  started: "Started",
  paused: "Paused",
  stopped: "Stopped",
};
function status(view: ConnectionView | undefined, error: boolean): string {
  if (!view) return error ? "Unavailable" : "Loading…";
  if (view.management === "operator") return "Operator managed";
  if (view.management === "missing-key") return "Needs encryption key";
  return states[view.state];
}
interface Props {
  id: ConnectionId;
  view: ConnectionView;
  busy: boolean;
  run: (input: ConnectionChange) => void;
}
function Controls({ id, view, busy, run }: Props): ReactElement {
  const [confirm, setConfirm] = useState<"disconnect" | "pause" | "resume">();
  const { details, revision } = view;
  const [provider, setProvider] = useState(details?.provider ?? "buttondown");
  const [mention, setMention] = useState(details?.requireMention ?? true);
  const [direct, setDirect] = useState(details?.allowDMs ?? false);
  const [capture, setCapture] = useState(details?.captureUrls ?? false);
  const secret = useRef<HTMLInputElement>(null);
  const app = useRef<HTMLInputElement>(null);
  const chat = id === "slack" || id === "matrix";
  const schedule = id === "publishing";
  const resume = view.state === "paused" || view.state === "stopped";
  const title = labels[id];
  const info = css("", styles.intro);
  const field = css("", styles.field);
  const caption = css("", styles.formLabel);
  if (view.management !== "owner")
    return (
      <p className={info}>
        {view.management === "operator"
          ? "The deployment manages this connection. Studio cannot replace it."
          : "Ask the operator to configure a stable Brain encryption key."}
      </p>
    );
  if (!window.isSecureContext)
    return (
      <p className={info}>
        Open Studio over HTTPS or localhost to change this connection.
      </p>
    );
  return (
    <>
      {view.prerequisite && <p className={info}>{view.prerequisite}</p>}
      <p className={info}>{guidance[id]}</p>
      {details && !schedule && <p className={info}>{details.identity}</p>}
      <form
        method="post"
        className={css("", styles.form)}
        onSubmit={(event) => {
          event.preventDefault();
          if (busy || schedule) return;
          const fields = new FormData(event.currentTarget);
          const get = (key: string): string =>
            String(fields.get(key) ?? "").trim();
          const token =
            id === "matrix"
              ? secret.current?.value
              : secret.current?.value.trim();
          const appToken = app.current?.value.trim();
          const button =
            event.nativeEvent instanceof SubmitEvent
              ? event.nativeEvent.submitter
              : null;
          if (!button) return;
          const input = chat
            ? {
                allowedChannels: get("channels")
                  .split(/[,\s]+/)
                  .filter(Boolean),
                requireMention: mention,
                allowDMs: direct,
                captureUrls: mention && capture,
                ...(id === "matrix"
                  ? { password: token === "" ? undefined : token }
                  : {
                      botToken: token === "" ? undefined : token,
                      appToken: appToken === "" ? undefined : appToken,
                    }),
              }
            : {
                apiKey: token === "" ? undefined : token,
                ...(id === "mail"
                  ? { from: get("sender") }
                  : {
                      provider,
                      ...(provider === "resend"
                        ? { sender: get("sender"), segment: get("segment") }
                        : {}),
                    }),
              };
          run({
            revision,
            action: button.getAttribute("value") === "test" ? "test" : "save",
            input,
          });
        }}
      >
        {id === "newsletter" && (
          <label className={field}>
            <span className={caption}>Delivery provider</span>
            <select
              value={provider}
              disabled={busy || !!details}
              onChange={(event) => setProvider(event.currentTarget.value)}
            >
              <option value="buttondown">Buttondown</option>
              <option value="resend">Resend</option>
            </select>
          </label>
        )}
        {!schedule && (
          <label className={field}>
            <span className={caption}>
              {id === "matrix"
                ? "Bot password"
                : id === "slack"
                  ? "Bot token (xoxb-)"
                  : "API key"}
            </span>
            <Input
              key={provider}
              ref={secret}
              disabled={busy}
              type="password"
              autoComplete="off"
              required={!details}
              placeholder={
                details ? "Leave blank to keep the current credential" : ""
              }
            />
          </label>
        )}
        {id === "slack" && (
          <label className={field}>
            <span className={caption}>App token (xapp-)</span>
            <Input
              ref={app}
              type="password"
              autoComplete="off"
              required={!details}
              disabled={busy}
              placeholder={
                details ? "Leave blank to keep the current token" : ""
              }
            />
          </label>
        )}
        {(id === "mail" || (id === "newsletter" && provider === "resend")) && (
          <label className={field}>
            <span className={caption}>Sender address</span>
            <Input
              name="sender"
              type="email"
              defaultValue={details?.sender}
              required
              disabled={busy}
            />
          </label>
        )}
        {id === "newsletter" && provider === "resend" && (
          <label className={field}>
            <span className={caption}>Segment ID</span>
            <Input
              name="segment"
              defaultValue={details?.segment}
              required
              readOnly={!!details}
              disabled={busy}
            />
          </label>
        )}
        {chat && (
          <>
            <label className={field}>
              <span className={caption}>
                {id === "matrix" ? "Room IDs" : "Channel IDs"} · up to 20,
                separated by commas
              </span>
              <Input
                name="channels"
                required
                disabled={busy}
                defaultValue={details?.channels?.join(", ")}
                placeholder={
                  id === "matrix" ? "!room:example.org" : "C0123456789"
                }
              />
            </label>
            {(
              [
                ["Require a mention", mention, setMention],
                ["Allow direct messages", direct, setDirect],
                [
                  "Capture links without a mention",
                  mention && capture,
                  setCapture,
                ],
              ] as const
            ).map(([label, checked, set], index) => (
              <label className={css("", styles.row)} key={label}>
                <span className={css("", styles.rowWhat)}>{label}</span>
                <Switch
                  className={css("", styles.fixedControl)}
                  checked={checked}
                  disabled={busy || (index === 2 && !mention)}
                  onCheckedChange={set}
                />
              </label>
            ))}
            <span className={css("", styles.rowDetail)}>
              Shared spaces can record messages even when replies require a
              mention. Direct messages are outside the selected rooms.
            </span>
          </>
        )}
        <div className={css("", styles.actions)}>
          {!schedule && (
            <>
              <Button type="submit" value="save" disabled={busy}>
                {details ? "Save changes" : "Connect"}
              </Button>
              <Button
                type="submit"
                value="test"
                disabled={busy}
                variant="outline"
              >
                Test connection
              </Button>
            </>
          )}
          {details && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setConfirm(resume ? "resume" : "pause")}
            >
              {resume ? "Resume" : "Pause"}
            </Button>
          )}
          {details && !schedule && (
            <Button
              type="button"
              variant="link"
              xstyle={styles.quietDanger}
              disabled={busy}
              onClick={() => setConfirm("disconnect")}
            >
              Disconnect
            </Button>
          )}
        </div>
      </form>
      {confirm && (
        <ConfirmDialog
          titleId={`confirm-${id}`}
          title={`${confirm === "disconnect" ? "Disconnect" : confirm === "pause" ? "Pause" : "Resume"} ${title}?`}
          mark="!"
          cancelLabel="Cancel"
          confirmLabel={
            confirm === "disconnect"
              ? "Disconnect"
              : confirm === "pause"
                ? "Pause"
                : "Resume"
          }
          pending={busy}
          onCancel={() => setConfirm(undefined)}
          onConfirm={() => {
            run({ revision, action: confirm });
            setConfirm(undefined);
          }}
        >
          <p>
            {schedule
              ? guidance.publishing
              : confirm === "disconnect"
                ? "This removes the saved credentials, not provider access or existing content. Revoke access separately with the provider."
                : confirm === "pause"
                  ? "This stops new activity but keeps the settings. Work already in progress can finish. Queued deliveries may fail or retry."
                  : "This reactivates the saved settings. Pending work may run."}
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}

export function ManagedConnection({ id }: { id: ConnectionId }): ReactElement {
  const api = useStudioApi();
  const path = connectionPath(id);
  const [view, setView] = useState<ConnectionView>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void api
      .fetch(path, {
        signal: controller.signal,
        cache: "no-store",
        redirect: "error",
      })
      .then(async (response) => {
        const current = connectionViewSchema.parse(await response.json());
        if (!controller.signal.aborted) setView(current);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError(true);
          setMessage(
            "Could not read settings. Check the encryption key and reload.",
          );
        }
      });
    return (): void => controller.abort();
  }, [api, path]);
  async function run(input: ConnectionChange): Promise<void> {
    setBusy(true);
    setError(false);
    setMessage("Checking…");
    try {
      const response = await api.fetch(path, {
        method: "POST",
        mode: "same-origin",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!response.ok) {
        setError(true);
        setMessage(
          response.status === 409
            ? "Settings changed. Reload to continue."
            : response.status === 422
              ? "Check the credentials, identity and permissions. Disconnect before switching accounts or lists."
              : response.status === 400
                ? "Check the fields and try again."
                : "Could not confirm the change. Reload to check the saved settings.",
        );
        return;
      }
      const next = connectionViewSchema.parse(await response.json());
      setView(next);
      setMessage(
        input.action === "test"
          ? `Checked ${next.verified}. No message was sent or settings saved.`
          : input.action === "disconnect"
            ? "Disconnected."
            : next.state === "paused"
              ? "Paused. Settings retained."
              : id === "publishing"
                ? "Schedules resumed."
                : "Saved. Check delivery separately.",
      );
    } catch {
      // Never display provider payloads or automatically retry an ambiguous write.
      setError(true);
      setMessage("Could not confirm the change. Reload to check settings.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className={css("", styles.rows)}>
      <summary className={css("", styles.disclosure)}>
        {labels[id]}{" "}
        <span
          className={css(
            "",
            view?.state === "started" ? styles.here : styles.role,
          )}
        >
          {status(view, error)}
        </span>
      </summary>
      <div className={css("", styles.connectionBody)}>
        {view && (
          <Controls
            id={id}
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
