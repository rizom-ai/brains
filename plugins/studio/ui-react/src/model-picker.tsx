/** @jsxImportSource react */
import { Button, Input } from "@brains/app-ui-react";
import type { ConnectionType } from "@brains/contracts/owner-connection";
import {
  modelCatalogSchema,
  modelsPath,
  type ModelCatalog,
  type ModelView,
} from "@brains/contracts/owner-models";
import { useState, useEffect, type ReactElement } from "react";
import {
  display,
  hints,
  nameOf,
  providerLabel,
  providerOf,
  type Task,
} from "./model-options";
import { ModelProviderEditor } from "./model-providers";
import {
  accountStyles as styles,
  accountClass as css,
} from "./studio-account.styles";
import { models } from "./studio-models.styles";
import { useStudioApi } from "./studio-api-context";
const detail = css("", styles.rowDetail);
const empty: ModelCatalog = { ids: [], failed: [] };
function useCatalog(
  view: ModelView,
  task: Task,
): {
  catalog: ModelCatalog;
  loading: boolean;
  error: boolean;
  refresh: () => void;
} {
  const api = useStudioApi();
  const { role, discover } = task;
  const { revision } = view;
  const [catalog, setCatalog] = useState<ModelCatalog>(empty);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!discover?.length) return;
    const controller = new AbortController();
    async function load(): Promise<void> {
      setLoading(true);
      setError(false);
      setCatalog(empty);
      try {
        const response = await api.fetch(modelsPath, {
          mode: "same-origin",
          cache: "no-store",
          redirect: "error",
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({ action: "catalog", role, revision }),
        });
        if (!response.ok) throw new Error("Unavailable");
        const result = modelCatalogSchema.parse(await response.json());
        if (!controller.signal.aborted) setCatalog(result);
      } catch {
        // Keep explicit operator choices usable if discovery is offline.
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return (): void => controller.abort();
  }, [api, revision, role, discover, attempt]);
  return { catalog, loading, error, refresh: () => setAttempt((n) => n + 1) };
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
  onSaved: (revision: number, message: string) => Promise<void>;
  select: (id: string) => void;
  back: () => void;
}): ReactElement {
  const [query, setQuery] = useState("");
  const [setup, setSetup] = useState<string>();
  const [expanded, setExpanded] = useState<string[]>([]);
  const { catalog, loading, error, refresh } = useCatalog(view, task);
  const { role, options, running, fallback, discover = [] } = task;
  const effort = role === "reasoningEffort";
  const current = view.choices[role];
  const selected = current ?? fallback;
  if (setup)
    return (
      <ModelProviderEditor
        provider={setup}
        types={types}
        fromPicker
        view={view}
        back={() => setSetup(undefined)}
        onSaved={async (revision) => {
          await onSaved(
            revision,
            "Provider connected. Choose a model to use it.",
          );
          setSetup(undefined);
        }}
      />
    );
  const groups = effort
    ? ["effort"]
    : [
        ...new Set([
          providerOf(running),
          ...options.map((item) => providerOf(item.id)),
          ...discover,
          providerOf(selected),
          providerOf(fallback),
        ]),
      ].filter(Boolean);
  const matches = (...text: string[]): boolean =>
    query
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .every((word) => text.join(" ").toLowerCase().includes(word));
  const ids = [
    ...new Set([
      running,
      selected,
      fallback,
      ...options.map((item) => item.id),
      ...catalog.ids,
    ]),
  ].filter(Boolean);
  const results = ids.filter((id) =>
    matches(id, nameOf(id), providerLabel(view, providerOf(id))),
  );
  const accounts = view.providers.filter(
    (p) =>
      groups.includes(p.id) &&
      (p.access === "missing" || p.access === "paused"),
  );
  const additional = accounts.filter(
    (p) => !results.some((id) => providerOf(id) === p.id),
  );
  return (
    <section className={css("", styles.section, styles.stack)}>
      <Button className={css("", models.back)} variant="link" onClick={back}>
        ← Models
      </Button>
      {effort ? (
        <span className={detail}>{hints[role]}</span>
      ) : (
        <Input
          type="search"
          placeholder="Search models or providers"
          aria-label="Search models"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      )}
      {loading && (
        <span role="status" className={detail}>
          Checking available models…
        </span>
      )}
      {(error || catalog.failed.length > 0) && (
        <div role="status" className={detail}>
          Could not load{" "}
          {error
            ? "the model catalog"
            : catalog.failed.map((id) => providerLabel(view, id)).join(", ")}
          .{" "}
          <Button variant="link" onClick={refresh}>
            Try again
          </Button>
        </div>
      )}
      {groups.map((provider) => {
        const rows = results.filter(
          (id) => effort || providerOf(id) === provider,
        );
        if (!rows.length) return null;
        const account = accounts.find((p) => p.id === provider);
        const label = providerLabel(view, provider);
        const shown =
          query || expanded.includes(provider) ? rows : rows.slice(0, 6);
        return (
          <div key={provider} className={css("", styles.form)}>
            {!effort && (
              <h2 className={css("", models.group)}>
                {label} · {provider === "local" ? "Operator’s server" : "Cloud"}
              </h2>
            )}
            {shown.map((id) => {
              const option = options.find((item) => item.id === id);
              const reset = !!current && id === fallback;
              const blocked = !(reset || account) && !!option?.unavailable;
              const action =
                id === selected
                  ? id === running
                    ? "Current"
                    : "Saved"
                  : reset
                    ? "Restore"
                    : blocked
                      ? "Unavailable"
                      : account
                        ? account.access === "paused"
                          ? "Resume"
                          : "Connect"
                        : "Select";
              const description = effort
                ? ({
                    low: "Favor speed.",
                    medium: "Balance speed and reasoning.",
                    high: "Allow more time for complex work.",
                  }[id] ?? id)
                : blocked
                  ? option.unavailable
                  : reset
                    ? "Operator setting"
                    : id;
              return (
                <button
                  key={id}
                  type="button"
                  className={css("", models.selection)}
                  disabled={selected === id || blocked}
                  aria-label={`${action} ${nameOf(id)}`}
                  onClick={() => {
                    if (reset) select("");
                    else if (account) setSetup(provider);
                    else select(id);
                  }}
                >
                  <span className={css("", styles.rowWhat)}>
                    <span className={css("", styles.rowName)}>
                      {nameOf(id)}
                    </span>
                    <span className={detail}>{description}</span>
                  </span>
                  <span className={css("", models.choice)}>{action}</span>
                </button>
              );
            })}
            {shown.length < rows.length && (
              <Button
                variant="link"
                onClick={() => setExpanded((old) => [...old, provider])}
              >
                Show all {rows.length} {label} models
              </Button>
            )}
          </div>
        );
      })}
      {!loading && !results.length && (
        <span role="status" className={detail}>
          {query ? "No matching models." : "No models available yet."}
        </span>
      )}
      {current && (!fallback || fallback === current) && (
        <Button variant="outline" onClick={() => select("")}>
          Use operator setting: {display(view, role, fallback)}
        </Button>
      )}
      {!!additional.length && (
        <div className={css("", styles.stack)}>
          <div>
            <h2 className={css("", models.group)}>Add a provider</h2>
            <span className={detail}>
              Connect a shared key to see its models here.
            </span>
          </div>
          <div className={css("", styles.inline)}>
            {additional.map((p) => (
              <Button
                key={p.id}
                variant="outline"
                onClick={() => setSetup(p.id)}
              >
                {p.access === "paused" ? "Resume" : "Connect"} {p.label}
              </Button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
