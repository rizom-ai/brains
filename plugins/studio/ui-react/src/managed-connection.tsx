/** @jsxImportSource react */
import { stepped } from "@brains/utils/state-machine";
import {
  Button,
  ConfirmDialog,
  Input,
  NativeSelect,
  Switch,
} from "@brains/app-ui-react";
import {
  connectionPath,
  connectionRefusalSchema,
  connectionViewSchema,
  type ConnectionChange,
  type ConnectionType,
  type ConnectionField,
  type ConnectionInstance,
  type ConnectionView,
} from "@brains/contracts/owner-connection";
import { useRef, useState, type ReactElement } from "react";
import {
  connectionMachine,
  type ConnectionAction,
  type ConnectionWork,
} from "./connection-change-machine";
import { useStudioApi } from "./studio-api-context";
import {
  accountClass as css,
  accountStyles as styles,
} from "./studio-account.styles";

interface Props {
  type: ConnectionType;
  instance: ConnectionInstance | undefined;
  view: ConnectionView;
  onBack(): void;
  inlineSetup?: boolean;
  /** Details a setup link filled in, for the person to check. */
  prefill?: Record<string, string> | undefined;
  backLabel?: string;
  onSaved(view: ConnectionView, message: string): void;
}
const labels: Record<ConnectionAction, string> = {
  disconnect: "Disconnect",
  pause: "Pause",
  resume: "Resume",
};
const consequences: Record<ConnectionAction, string> = {
  disconnect:
    "This removes the saved credentials from this Brain. Existing content stays. Revoke access separately with the provider.",
  pause:
    "This stops new activity but keeps your settings. Work already running can finish. Queued deliveries may fail or retry.",
  resume: "This reactivates the saved settings. Pending work may run.",
};
function secret(field: ConnectionField): boolean {
  return field.kind === "secret" || field.kind === "password";
}
const uncertain =
  "Could not confirm the change. Reload to check the saved settings before trying again.";
const fieldClass = css("", styles.field);
const caption = css("", styles.formLabel);
const detail = css("", styles.rowDetail);

export function ManagedConnection({
  type,
  instance,
  view,
  onBack,
  inlineSetup,
  prefill = {},
  backLabel,
  onSaved,
}: Props): ReactElement {
  const api = useStudioApi();
  const [provider, setProvider] = useState(
    String(
      instance?.values["provider"] ??
        prefill["provider"] ??
        type.variants?.[0]?.id ??
        "",
    ),
  );
  const variant = type.variants?.find((option) => option.id === provider);
  const fields = [...type.fields, ...(variant?.fields ?? [])];
  const [toggles, setToggles] = useState<Record<string, boolean>>({});
  const [work, setWork] = useState<ConnectionWork>({
    kind: "editing",
    error: "",
  });
  const move = (
    step: Parameters<typeof connectionMachine.next>[1],
    next: ConnectionWork,
  ): void =>
    setWork((current) => stepped(connectionMachine, current, step, next));
  const busy = work.kind === "testing" || work.kind === "changing";
  const blocked = work.kind === "blocked";
  const error = "error" in work ? work.error : "";
  const review = "review" in work ? work.review : undefined;
  const confirm = "action" in work ? work.action : undefined;
  const secrets = useRef(new Map<string, HTMLInputElement>());
  // Another account takes the place of this one, so its details are asked anew.
  const [replacing, setReplacing] = useState(false);
  const replace = instance && !inlineSetup ? type.replace : undefined;
  const policyBlocked = instance?.state === "blocked";
  const resume = instance?.state === "paused" || instance?.state === "stopped";
  // The provider's own consent checks the app, so there is nothing to test.
  const next = resume ? undefined : type.next;
  const title = instance?.name ?? type.title;
  const disabled = busy || blocked;
  function checked(key: string): boolean {
    return (
      toggles[key] ??
      Boolean(
        instance?.values[key] ?? fields.find((f) => f.key === key)?.checked,
      )
    );
  }
  function invalidate(): void {
    // One that is blocked stays so, and keeps saying why.
    if (blocked) move("block", { kind: "blocked", error });
    else move("edit", { kind: "editing", error: "" });
  }
  async function run(
    change: ConnectionChange,
    summary: string[] = [],
  ): Promise<void> {
    if (disabled || !window.isSecureContext || view.management !== "owner")
      return;
    if (change.action === "test") move("test", { kind: "testing" });
    else move("change", { kind: "changing", review, action: confirm });
    const refuse = (reason: string): void =>
      move("refuse", { kind: "editing", error: reason });
    try {
      const response = await api.postJson(connectionPath(type.id), change, {
        mode: "same-origin",
        redirect: "error",
      });
      if (!response.ok) {
        switch (response.status) {
          case 400:
            refuse("Check the fields and their required formats.");
            break;
          case 412:
            refuse(
              "Use a different account and channels for each connection. Edit the existing connection to change its settings.",
            );
            break;
          case 422: {
            const refusal = connectionRefusalSchema.safeParse(
              await response.json().catch(() => undefined),
            );
            refuse(
              refusal.success
                ? refusal.data.reason
                : "Could not verify the account. Check the credentials, access and permissions.",
            );
            break;
          }
          default:
            move("block", {
              kind: "blocked",
              error:
                response.status === 409
                  ? "Another admin changed these settings. Reload before editing."
                  : uncertain,
            });
        }
        return;
      }
      const saved = connectionViewSchema.parse(await response.json());
      if (change.action === "test") {
        if (!saved.verified) throw new Error("Missing verification");
        move("review", {
          kind: "reviewed",
          review: { identity: saved.verified, summary },
        });
        return;
      }
      for (const input of secrets.current.values()) input.value = "";
      setReplacing(false);
      const message =
        change.action === "disconnect"
          ? `${title} disconnected.`
          : change.action === "pause"
            ? `${title} paused. Settings retained.`
            : change.action === "resume"
              ? `${title} resumed.`
              : instance?.state === "paused"
                ? `${title} saved. Still paused.`
                : type.afterChange
                  ? `${title} saved.`
                  : `${title} saved. Check delivery separately.`;
      onSaved(saved, [message, type.afterChange].filter(Boolean).join(" "));
      move("finish", { kind: "editing", error: "" });
      if (change.action === "save" && next) window.location.assign(next.path);
    } catch {
      // A write may have committed. Never retry or render an untrusted provider response.
      move("block", { kind: "blocked", error: uncertain, review });
    }
  }
  return (
    <section className={css("", styles.section)}>
      <Button variant="link" disabled={busy} onClick={onBack}>
        ← {backLabel ?? (instance ? "Connections" : "Add connection")}
      </Button>
      {instance && (
        <p className={css("", styles.note)}>
          {instance.identity}
          {instance.status
            ? ` · ${instance.status.text}`
            : instance.state === "paused"
              ? " · Paused"
              : ""}
        </p>
      )}
      {view.prerequisite && (
        <p className={css("", styles.note)}>{view.prerequisite}</p>
      )}
      {!policyBlocked && !(inlineSetup && instance) && (
        <form
          method="post"
          autoComplete="off"
          onInput={invalidate}
          onSubmit={(event) => {
            event.preventDefault();
            if (disabled) return;
            const submitter =
              event.nativeEvent instanceof SubmitEvent
                ? event.nativeEvent.submitter
                : null;
            const save =
              inlineSetup === true ||
              next !== undefined ||
              (review && submitter?.getAttribute("value") === "save");
            const data = new FormData(event.currentTarget);
            const input: Record<string, unknown> = {};
            const summary: string[] = [];
            const name = String(data.get("_name") ?? "").trim();
            if (name) summary.push(`Connection: ${name}`);
            if (variant) {
              input["provider"] = variant.id;
              summary.push(`Provider: ${variant.title}`);
            }
            for (const field of fields) {
              const { key, kind, label, enabledBy } = field;
              if (secret(field)) {
                const raw = secrets.current.get(key)?.value ?? "";
                const value = kind === "secret" ? raw.trim() : raw;
                if (value) input[key] = value;
              } else if (kind === "toggle") {
                const value =
                  (!enabledBy || checked(enabledBy)) && checked(key);
                input[key] = value;
                summary.push(`${label}: ${value ? "Yes" : "No"}`);
              } else {
                const text = String(data.get(key) ?? "").trim();
                input[key] =
                  kind === "list" ? text.split(/[,\s]+/).filter(Boolean) : text;
                summary.push(`${label}: ${text}`);
              }
            }
            void run(
              {
                action: save ? "save" : "test",
                instanceId: instance?.id,
                revision: view.revision,
                name: name || undefined,
                input,
              },
              summary,
            );
          }}
        >
          <div hidden={!!review}>
            <div className={css("", styles.stack)}>
              <h2 className={css("", styles.subsection, styles.subTitle)}>
                {inlineSetup
                  ? `Connect ${type.title}`
                  : replacing && replace
                    ? replace.label
                    : instance
                      ? "Edit settings"
                      : "Set up your account"}
              </h2>
              <span className={detail}>
                {replacing && replace ? replace.hint : type.guidance}
              </span>
              {Object.keys(prefill).length > 0 && (
                <p role="note" className={css("", styles.note)}>
                  The link you opened filled in some details. Check them before
                  you save.
                </p>
              )}
              {type.limit > 1 && (
                <label className={fieldClass}>
                  <span className={caption}>Connection name</span>
                  <Input
                    name="_name"
                    defaultValue={instance?.name}
                    maxLength={64}
                    required
                    disabled={disabled}
                    placeholder="A name your team will recognize"
                  />
                </label>
              )}
              {type.variants && (
                <label className={fieldClass}>
                  <span className={caption}>Delivery provider</span>
                  <NativeSelect
                    disabled={
                      disabled || !!instance || type.variants.length === 1
                    }
                    value={provider}
                    onChange={(event) => {
                      setProvider(event.currentTarget.value);
                      setToggles({});
                      invalidate();
                    }}
                  >
                    {type.variants.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.title}
                      </option>
                    ))}
                  </NativeSelect>
                </label>
              )}
              {fields
                .filter((f) => f.kind !== "toggle")
                .map((field) => {
                  const anew = replacing && field.fixed;
                  const value = anew
                    ? undefined
                    : (instance?.values[field.key] ?? prefill[field.key]);
                  return (
                    <label
                      key={
                        secret(field) || !type.fields.includes(field)
                          ? `${provider}-${field.key}`
                          : `${field.key}${anew ? "-anew" : ""}`
                      }
                      className={fieldClass}
                    >
                      <span className={caption}>{field.label}</span>
                      {secret(field) ? (
                        <Input
                          type="password"
                          required={!instance || replacing}
                          autoComplete="off"
                          disabled={disabled}
                          placeholder={
                            instance && !replacing
                              ? "Leave blank to keep the current credential"
                              : undefined
                          }
                          ref={(node) => {
                            if (node) secrets.current.set(field.key, node);
                            else secrets.current.delete(field.key);
                          }}
                        />
                      ) : (
                        <Input
                          name={field.key}
                          required={!field.optional}
                          disabled={disabled}
                          readOnly={!!instance && field.fixed && !replacing}
                          type={field.kind === "email" ? "email" : "text"}
                          defaultValue={
                            Array.isArray(value)
                              ? value.join(", ")
                              : String(value ?? "")
                          }
                        />
                      )}
                      {field.hint && (
                        <span className={detail}>{field.hint}</span>
                      )}
                    </label>
                  );
                })}
            </div>
            {fields.some((field) => field.kind === "toggle") && (
              <div className={css("", styles.rows)}>
                {fields
                  .filter((f) => f.kind === "toggle")
                  .map((field) => {
                    const enabled =
                      !field.enabledBy || checked(field.enabledBy);
                    return (
                      <label key={field.key} className={css("", styles.row)}>
                        <span className={css("", styles.rowWhat)}>
                          <span className={css("", styles.rowName)}>
                            {field.label}
                          </span>
                          {field.hint && (
                            <span className={detail}>{field.hint}</span>
                          )}
                        </span>
                        <Switch
                          aria-label={field.label}
                          className={css("", styles.fixedControl)}
                          checked={enabled && checked(field.key)}
                          disabled={!enabled || disabled}
                          onCheckedChange={(value) => {
                            invalidate();
                            setToggles((current) => ({
                              ...current,
                              [field.key]: value,
                            }));
                          }}
                        />
                      </label>
                    );
                  })}
              </div>
            )}
          </div>
          {review && (
            <div role="status" className={css("", styles.rows)}>
              <h2 className={css("", styles.subTitle)}>Review {type.title}</h2>
              <p className={css("", styles.intro)}>
                Checked {review.identity}. No content was sent or settings
                saved.
                {type.afterChange && ` ${type.afterChange}`}
              </p>
              {review.summary.map((line, index) => (
                <span className={detail} key={index}>
                  {line}
                </span>
              ))}
              {instance?.state === "paused" && (
                <p className={detail}>
                  Saving changes won’t resume this connection.
                </p>
              )}
            </div>
          )}
          <div className={css("", styles.actions)}>
            {review ? (
              <>
                <Button
                  type="submit"
                  variant="primary"
                  value="save"
                  disabled={disabled}
                >
                  {instance ? "Save changes" : `Connect ${type.title}`}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={invalidate}
                  disabled={busy}
                >
                  Back to settings
                </Button>
              </>
            ) : (
              <Button
                type="submit"
                variant="primary"
                value="test"
                disabled={disabled}
              >
                {inlineSetup
                  ? `Verify and connect ${type.title}`
                  : (next?.label ?? "Test connection")}
              </Button>
            )}
          </div>
        </form>
      )}
      {busy && (
        <p role="status" className={css("", styles.note)}>
          Checking…
        </p>
      )}
      {error && (
        <p
          role="alert"
          className={css("", styles.feedback, styles.feedbackError)}
        >
          {error}
        </p>
      )}
      {instance && !review && !view.inUse && (
        <div className={css("", styles.actions)}>
          {replace && !policyBlocked && !view.prerequisite && (
            <Button
              variant="outline"
              disabled={disabled}
              onClick={() => {
                invalidate();
                setReplacing(!replacing);
              }}
            >
              {replacing ? `Keep ${instance.identity}` : replace.label}
            </Button>
          )}
          {!policyBlocked && (
            <Button
              variant="outline"
              disabled={disabled}
              onClick={() =>
                move("ask", {
                  kind: "confirming",
                  action: resume ? "resume" : "pause",
                  error,
                })
              }
            >
              {resume ? "Resume" : "Pause"}
            </Button>
          )}
          {!inlineSetup && (
            <Button
              variant="link"
              disabled={disabled}
              xstyle={styles.quietDanger}
              onClick={() =>
                move("ask", { kind: "confirming", action: "disconnect", error })
              }
            >
              Disconnect
            </Button>
          )}
        </div>
      )}
      {confirm && instance && (
        <ConfirmDialog
          titleId="connection-change"
          title={`${labels[confirm]} ${title}?`}
          mark="!"
          confirmLabel={labels[confirm]}
          cancelLabel="Cancel"
          pending={busy}
          onCancel={() => move("cancel", { kind: "editing", error })}
          onConfirm={() =>
            void run({
              revision: view.revision,
              action: confirm,
              instanceId: instance.id,
            })
          }
          {...(confirm === "disconnect"
            ? { confirmVariant: "danger" as const }
            : {})}
        >
          <p>
            {consequences[confirm]} {type.afterChange}
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}
