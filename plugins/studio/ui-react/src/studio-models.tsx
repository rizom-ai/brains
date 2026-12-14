/** @jsxImportSource react */
import { Button, ConfirmDialog, NativeSelect } from "@brains/app-ui-react";
import {
  modelChoicesSchema,
  modelRoles,
  modelsPath,
  modelViewSchema,
  type ModelChoices,
  type ModelRole,
  type ModelView,
} from "@brains/contracts/owner-models";
import { useState, useEffect, type ReactElement } from "react";
import { useStudioApi } from "./studio-api-context";
import {
  accountStyles as styles,
  accountClass as css,
} from "./studio-account.styles";
import { StudioPageHead, studioAccessRequirement } from "./studio-page-head";
import { headStyles } from "./studio-page-head.styles";

const labels: Record<ModelRole, string> = {
  model: "Main model",
  embeddingModel: "Embeddings",
  reasoningEffort: "Reasoning effort",
  answerModel: "Local writing model",
  visionModel: "Local vision model",
  imageModel: "Image generation",
};
const hints: Record<ModelRole, string> = {
  model: "Chooses tools and handles conversations.",
  embeddingModel: "Builds the search index from your content.",
  reasoningEffort:
    "Higher effort can increase response time and cost on supported models.",
  answerModel: "Writes replies and drafts for a local model.",
  visionModel: "Describes uploaded images for a local model.",
  imageModel: "Creates images on request.",
};
const accessLabels = {
  operator: "Deployment-managed",
  owner: "Key saved",
  missing: "Not connected",
  paused: "Paused",
};
const transport = {
  mode: "same-origin",
  redirect: "error",
  cache: "no-store",
} as const;
const message =
  "Could not confirm the change. Reload to check the saved settings before trying again.";
const detail = css("", styles.rowDetail);
function indexSummary(index: ModelView["index"]): string {
  if (!index) return "Semantic indexing is disabled by the operator.";
  const progress = `${index.embeddedEntities} of ${index.embeddableEntities} items indexed`;
  return `${index.ready ? (index.failedEmbeddings ? "Index degraded" : "Index ready") : "Indexing"} · ${progress}${index.failedEmbeddings ? ` · ${index.failedEmbeddings} failed` : ""}`;
}
export default function StudioModels({
  openConnections,
}: {
  openConnections: () => void;
}): ReactElement {
  const api = useStudioApi();
  const [view, setView] = useState<ModelView>();
  const [draft, setDraft] = useState<ModelChoices>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(false);
  const [local, setLocal] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function refresh(initial: boolean): Promise<void> {
      try {
        const response = await api.fetch(modelsPath, {
          ...transport,
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Unavailable");
        const data = modelViewSchema.parse(await response.json());
        if (controller.signal.aborted) return;
        if (initial) {
          setView(data);
          setDraft(data.choices);
        } else {
          // Poll the index only. Never silently rebase an open form onto a new revision.
          setView((previous) => previous && { ...previous, index: data.index });
        }
        if (data.index && !data.index.ready)
          timer = setTimeout(() => void refresh(false), 5000);
      } catch {
        // A failed read or invalid response must not expose raw provider or storage errors.
        if (!controller.signal.aborted)
          setError(
            initial
              ? "Could not load models. Check the encryption key and reload."
              : "Index progress is unavailable. Reload for an update.",
          );
      }
    }
    void refresh(true);
    return (): void => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [api]);
  const embedding = view?.roles.find((item) => item.role === "embeddingModel");
  const target = draft.embeddingModel ?? embedding?.fallback;
  const rebuild = !!view?.index && target !== embedding?.running;
  const dirty = modelRoles.some((role) => draft[role] !== view?.choices[role]);
  const disabled =
    busy || !!error || !view?.writable || !window.isSecureContext;
  async function submit(checkLocal = false): Promise<void> {
    if (!view || busy || !window.isSecureContext) return;
    setBusy(true);
    setNotice("");
    try {
      const response = await api.fetch(modelsPath, {
        ...transport,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          checkLocal
            ? { action: "check-local" }
            : {
                revision: view.revision,
                choices: draft,
                ...(rebuild && { confirmRebuild: target }),
              },
        ),
      });
      if (checkLocal) {
        setLocal(
          response.ok
            ? "Model list reachable. Inference was not tested."
            : "Could not read the local model list.",
        );
        return;
      }
      if (!response.ok) {
        setError(
          response.status === 409
            ? "Settings changed. Reload before editing again."
            : response.status === 422
              ? "A provider or model is unavailable. Check Connections and reload."
              : message,
        );
        return;
      }
      const next = modelViewSchema.parse(await response.json());
      setView(next);
      setDraft(next.choices);
      setNotice(
        next.pending
          ? "Saved for the next restart."
          : "Saved. No restart needed.",
      );
    } catch {
      // An ambiguous write is never retried.
      if (checkLocal) setLocal("Could not read the local model list.");
      else setError(message);
    } finally {
      setBusy(false);
      setReview(false);
    }
  }
  function field(item: ModelView["roles"][number]): ReactElement {
    const { role, options, running, fallback } = item;
    const value = draft[role] ?? "";
    const fallbackName =
      fallback || (role === "imageModel" ? "Deployment default" : "Not set");
    return (
      <label className={css("", styles.field)} key={role}>
        <span className={css("", styles.formLabel)}>{labels[role]}</span>
        {options.length ? (
          <NativeSelect
            aria-label={labels[role]}
            disabled={disabled}
            value={value}
            onChange={(event) => {
              const next = { ...draft };
              if (!event.currentTarget.value) delete next[role];
              setDraft(
                modelChoicesSchema.parse(
                  event.currentTarget.value
                    ? { ...next, [role]: event.currentTarget.value }
                    : next,
                ),
              );
              setNotice("");
            }}
          >
            <option value="">Use deployment default</option>
            {options.map(({ id, unavailable }) => (
              <option key={id} disabled={!!unavailable} value={id}>
                {id}
                {unavailable ? ` — ${unavailable}` : ""}
              </option>
            ))}
          </NativeSelect>
        ) : (
          <span>{fallbackName} · Deployment-managed</span>
        )}
        <span className={detail}>
          {hints[role]}{" "}
          {options.length > 0 && `Running now: ${running || fallbackName}.`}
          {!value && fallback !== running && ` After restart: ${fallbackName}.`}
        </span>
        {role === "embeddingModel" && (
          <span className={detail} role="status">
            {indexSummary(view?.index)}
          </span>
        )}
      </label>
    );
  }
  return (
    <div className={css("", styles.connectionPage, headStyles.inset)}>
      <StudioPageHead
        model={{
          access: studioAccessRequirement("admin"),
          title: "Models",
          totals: [],
        }}
        intro="Choose how this Brain answers and searches. Changes apply to everyone after a full restart."
      />
      {!view && !error && <p role="status">Loading models…</p>}
      {view && (
        <>
          <section className={css("", styles.section, styles.stack)}>
            {view.pending && (
              <p className={css("", styles.note)}>
                Restart required. Ask the operator to restart the Brain,
                including the worker. Saved changes are not running yet.
              </p>
            )}
            {!view.writable ? (
              <p>
                Ask the operator to set the Brain encryption key to enable
                changes.
              </p>
            ) : (
              !window.isSecureContext && (
                <p>Use HTTPS or localhost to change models.</p>
              )
            )}
            {view.roles.slice(0, 2).map(field)}
            <details>
              <summary className={css("", styles.formLabel)}>
                Advanced models and reasoning
              </summary>
              <div className={css("", styles.stack, styles.subsection)}>
                {view.roles.slice(2).map(field)}
              </div>
            </details>
            {rebuild && (
              <p className={css("", styles.note)}>
                Changing embeddings rebuilds the full search index. Chat waits
                for indexing, and the provider may charge for processing your
                content.
              </p>
            )}
            <div className={css("", styles.actions)}>
              <Button
                variant="primary"
                disabled={disabled || !dirty}
                onClick={() => setReview(true)}
              >
                Review changes
              </Button>
              {dirty && (
                <Button
                  variant="link"
                  disabled={busy}
                  onClick={() => setDraft(view.choices)}
                >
                  Discard edits
                </Button>
              )}
            </div>
            {notice && <p role="status">{notice}</p>}
          </section>
          <section className={css("", styles.section)}>
            <h2 className={css("", styles.subTitle)}>AI providers</h2>
            <div className={css("", styles.rows)}>
              {view.providers.map(({ id, label, access }) => (
                <div key={id} className={css("", styles.row)}>
                  <strong className={css("", styles.rowName)}>{label}</strong>
                  <span className={detail}>{accessLabels[access]}</span>
                </div>
              ))}
            </div>
            <div className={css("", styles.actions)}>
              {view.providers.some((p) => p.id !== "local") && (
                <Button
                  variant="outline"
                  disabled={busy || dirty}
                  onClick={openConnections}
                >
                  Manage connections
                </Button>
              )}
              {view.providers.some((p) => p.id === "local") && (
                <Button
                  variant="outline"
                  disabled={busy || !window.isSecureContext}
                  onClick={() => void submit(true)}
                >
                  Check local runtime
                </Button>
              )}
            </div>
            {local && (
              <p role="status" className={detail}>
                {local}
              </p>
            )}
          </section>
          {review && (
            <ConfirmDialog
              titleId="review-models"
              title={
                rebuild
                  ? "Rebuild the search index?"
                  : "Save for the next restart?"
              }
              mark="!"
              pending={busy}
              confirmLabel={
                rebuild ? "Save and rebuild on restart" : "Save changes"
              }
              cancelLabel="Cancel"
              onCancel={() => setReview(false)}
              onConfirm={() => void submit()}
            >
              {view.roles
                .filter((item) => draft[item.role] !== view.choices[item.role])
                .map(({ role, fallback }) => (
                  <p key={role}>
                    {labels[role]}:{" "}
                    {draft[role] ?? (fallback || "Deployment default")}
                  </p>
                ))}
              <p>
                Selected providers can receive Brain content and may charge for
                usage.
              </p>
              {rebuild && (
                <p>
                  On restart, {target} will reprocess the entire index (
                  {view.index?.embeddableEntities} items). Chat will wait.
                  Switching back also requires a rebuild.
                </p>
              )}
            </ConfirmDialog>
          )}
        </>
      )}
      {error && (
        <p
          role="alert"
          className={css("", styles.feedback, styles.feedbackError)}
        >
          {error}
        </p>
      )}
    </div>
  );
}
