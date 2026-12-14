/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import {
  connectionPath,
  connectionViewSchema,
  type ConnectionType,
  type ConnectionView,
} from "@brains/contracts/owner-connection";
import type { ModelView } from "@brains/contracts/owner-models";
import { useState, type ReactElement } from "react";
import { ManagedConnection } from "./managed-connection";
import {
  display,
  exposure,
  hints,
  nameOf,
  providerLabel,
  providerOf,
  type Task,
} from "./model-options";
import {
  accountStyles as styles,
  accountClass as css,
} from "./studio-account.styles";
import { models } from "./studio-models.styles";
import { useStudioApi } from "./studio-api-context";
const detail = css("", styles.rowDetail);
function Option({
  title,
  description,
  action,
  select,
  disabled,
}: {
  title: string;
  description: string;
  action: string;
  select: () => void;
  disabled?: boolean;
}): ReactElement {
  return (
    <button
      type="button"
      className={css("", models.selection)}
      aria-label={`${action} ${title}`}
      onClick={select}
      disabled={disabled}
    >
      <span className={css("", styles.rowWhat)}>
        <span className={css("", styles.rowName)}>{title}</span>
        <span className={detail}>{description}</span>
      </span>
      <span className={css("", models.choice)}>{action}</span>
    </button>
  );
}
export function ModelPicker({
  task,
  view,
  types,
  onSaved,
  select,
  back,
}: {
  task: Task;
  view: ModelView;
  types: readonly ConnectionType[];
  onSaved: (revision: number) => Promise<void>;
  select: (id: string) => void;
  back: () => void;
}): ReactElement {
  const api = useStudioApi();
  const [provider, setProvider] = useState("");
  const [setup, setSetup] = useState<{
    type: ConnectionType;
    account: ConnectionView;
  }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { role, options, running, fallback } = task;
  const effort = role === "reasoningEffort";
  const current = view.choices[role];
  const ids = [...new Set(options.map((o) => providerOf(o.id)))];
  const choosing = !provider && !effort;
  const choices = options.filter(
    (o) => effort || providerOf(o.id) === provider,
  );
  function reset(): void {
    setProvider("");
    setSetup(undefined);
    setError("");
  }
  async function choose(id: string): Promise<void> {
    const access = view.providers.find((p) => p.id === id)?.access;
    if (access !== "missing" && access !== "paused") {
      const group = options.filter((o) => providerOf(o.id) === id);
      const only = group[0];
      if (
        group.length === 1 &&
        only &&
        !only.unavailable &&
        only.id !== selected
      )
        select(only.id);
      else setProvider(id);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const type = types.find((t) => t.id === `ai-${id}`);
      if (!type) throw new Error("Missing connection");
      const response = await api.fetch(connectionPath(type.id), {
        mode: "same-origin",
        redirect: "error",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Unavailable");
      const account = connectionViewSchema.parse(await response.json());
      if (
        account.management !== "owner" ||
        account.revision !== view.revision ||
        (access === "paused"
          ? account.instances[0]?.state !== "paused"
          : account.instances.length > 0)
      )
        throw new Error("Stale account");
      setSetup({ type, account });
      setProvider(id);
    } catch {
      // No secrets or provider responses belong in the page.
      setError(
        "Could not open that connection. Reload to check the latest settings.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function connected(revision: number): Promise<void> {
    setBusy(true);
    setSetup(undefined);
    try {
      await onSaved(revision);
    } finally {
      setBusy(false);
    }
  }
  if (setup)
    return (
      <ManagedConnection
        key={setup.type.id}
        inlineSetup
        type={setup.type}
        instance={setup.account.instances[0]}
        view={setup.account}
        onBack={reset}
        onSaved={(next) => void connected(next.revision)}
      />
    );
  const selected = current ?? fallback;
  return (
    <section className={css("", styles.section, styles.stack)}>
      <Button
        className={css("", models.back)}
        variant="link"
        disabled={busy}
        onClick={choosing || effort ? back : reset}
      >
        ← {choosing || effort ? "Models" : "Providers"}
      </Button>
      <div>
        <h2 className={css("", models.title)}>
          {choosing
            ? "Choose a provider"
            : effort
              ? "Choose reasoning effort"
              : `${providerLabel(view, provider)} models`}
        </h2>
        <span className={detail}>
          {choosing || effort
            ? hints[role]
            : exposure(view, task, choices[0]?.id ?? "")}
        </span>
      </div>
      {choosing
        ? ids.map((id) => {
            const access = view.providers.find((p) => p.id === id)?.access;
            const group = options.filter((o) => providerOf(o.id) === id);
            const needsKey = access === "missing" || access === "paused";
            const blocked = !needsKey && group.every((o) => o.unavailable);
            const title = providerLabel(view, id);
            return (
              <Option
                key={id}
                title={title}
                action={
                  blocked
                    ? "Unavailable"
                    : access === "paused"
                      ? "Manage"
                      : needsKey
                        ? "Connect"
                        : "Choose"
                }
                disabled={busy || blocked}
                select={() => void choose(id)}
                description={
                  blocked
                    ? (group[0]?.unavailable ?? "Not available")
                    : `${id === "local" ? "Operator’s server" : "Cloud"} · ${group.map((o) => nameOf(o.id)).join(", ")}${access === "paused" ? " · Key paused" : access === "missing" ? " · API key needed" : access === "owner" ? " · Key saved" : ""}`
                }
              />
            );
          })
        : choices.map(({ id, unavailable }) => {
            const picked = selected === id;
            return (
              <Option
                key={id}
                title={nameOf(id)}
                action={
                  picked
                    ? id === running
                      ? "Current"
                      : "Saved"
                    : unavailable
                      ? "Unavailable"
                      : "Select"
                }
                select={() => select(id)}
                disabled={busy || picked || !!unavailable}
                description={
                  unavailable ??
                  (effort
                    ? ({
                        low: "Favor speed.",
                        medium: "Balance speed and reasoning.",
                        high: "Allow more time for complex work.",
                      }[id] ?? id)
                    : id)
                }
              />
            );
          })}
      {current && (choosing || effort) && (
        <Button variant="outline" disabled={busy} onClick={() => select("")}>
          Use operator setting: {display(view, role, fallback)}
        </Button>
      )}
      {busy && <p role="status">Checking connection…</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
