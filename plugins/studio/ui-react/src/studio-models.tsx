/** @jsxImportSource react */
import { stepped } from "@brains/utils/state-machine";
import { Button } from "@brains/app-ui-react";
import type { ConnectionType } from "@brains/contracts/owner-connection";
import {
  modelChoicesSchema,
  modelsPath,
  modelViewSchema,
  type ModelRole,
  type ModelView,
} from "@brains/contracts/owner-models";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactElement,
} from "react";
import {
  display,
  exposure,
  hints,
  labels,
  pendingTasks,
  type Task,
} from "./model-options";
import { ModelPicker } from "./model-picker";
import { ModelProviders, ModelProviderEditor } from "./model-providers";
import { modelsPageMachine, type ModelsWork } from "./models-page-machine";
import { useStudioApi } from "./studio-api-context";
import {
  accountStyles as styles,
  accountClass as css,
} from "./studio-account.styles";
import { models } from "./studio-models.styles";
import { StudioPageHead, studioAccessRequirement } from "./studio-page-head";
import { headStyles } from "./studio-page-head.styles";

const transport = {
  mode: "same-origin",
  redirect: "error",
  cache: "no-store",
} as const;
const detail = css("", styles.rowDetail);
const advanced: ModelRole[] = ["reasoningEffort", "answerModel", "visionModel"];
const conflict = "Settings changed. Reload before editing again.";
const uncertain =
  "Could not confirm the change. Reload to check the saved settings before trying again.";
function IndexProgress({ index }: { index: ModelView["index"] }): ReactElement {
  if (!index)
    return <span className={detail}>Semantic indexing is disabled.</span>;
  const { ready, failedEmbeddings, embeddedEntities, embeddableEntities } =
    index;
  return (
    <div role="status" className={detail}>
      {ready
        ? failedEmbeddings
          ? "Index degraded"
          : "Index ready"
        : "Indexing"}{" "}
      · {embeddedEntities} of {embeddableEntities} items indexed
      {failedEmbeddings > 0 && ` · ${failedEmbeddings} failed`}
      {!ready && (
        <>
          <progress
            className={css("", models.progress)}
            aria-label="Search indexing"
            max={embeddableEntities || 1}
            value={embeddedEntities}
          />
          Chat waits for indexing to finish.
        </>
      )}
    </div>
  );
}
type Step =
  | { page: "overview" }
  | { page: "pick"; role: ModelRole }
  | { page: "review"; role: ModelRole; id: string }
  | { page: "provider"; provider: string }
  | { page: "pending" };
export default function StudioModels({
  types = [],
}: {
  types?: readonly ConnectionType[];
}): ReactElement {
  const api = useStudioApi();
  const [view, setView] = useState<ModelView>();
  const [step, setStep] = useState<Step>({ page: "overview" });
  const [work, setWork] = useState<ModelsWork>({ kind: "ready", notice: "" });
  const move = useCallback(
    (
      step: Parameters<typeof modelsPageMachine.next>[1],
      next: ModelsWork,
    ): void =>
      setWork((current) => stepped(modelsPageMachine, current, step, next)),
    [],
  );
  const fail = useCallback(
    (error: string): void => move("fail", { kind: "failed", error }),
    [move],
  );
  const busy = work.kind === "busy";
  const restarting = work.kind === "restarting";
  const hasFailed = work.kind === "failed";
  const notice = "notice" in work ? work.notice : "";
  const [expanded, setExpanded] = useState(false);
  const [local, setLocal] = useState("");
  const [providersOpen, setProvidersOpen] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const requested = useRef(false);
  useEffect(() => {
    if (hasFailed) return undefined;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();
    const schedule = (): void => {
      timer = setTimeout(() => void refresh(false), restarting ? 1500 : 5000);
    };
    async function refresh(initial: boolean): Promise<void> {
      try {
        const response = await api.fetch(modelsPath, {
          ...transport,
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Unavailable");
        const data = modelViewSchema.parse(await response.json());
        if (controller.signal.aborted) return;
        if (restarting) {
          if (data.pending) throw new Error("Still restarting");
          setView(data);
          move("apply", { kind: "ready", notice: "Changes applied." });
          return;
        }
        // Only follow progress. An open picker must stay bound to the revision it saw.
        if (initial) setView(data);
        else setView((old) => old && { ...old, index: data.index });
        if (data.index && !data.index.ready) schedule();
      } catch {
        // The web listener disappears briefly during a controlled restart. Retry
        // only the read, never the request to save settings or restart the Brain.
        if (controller.signal.aborted) return;
        if (restarting && Date.now() - started < 90000) {
          schedule();
          return;
        }
        fail(
          restarting
            ? "Still waiting for the Brain. Reload or ask your operator to check startup."
            : initial
              ? "Could not load models. Check the encryption key and reload."
              : "Index progress is unavailable. Reload for an update.",
        );
      }
    }
    if (restarting) schedule();
    else void refresh(true);
    return (): void => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [api, restarting, hasFailed, move, fail]);
  function go(next: Step): void {
    setStep(next);
    move("tell", { kind: "ready", notice: "" });
    top.current?.focus();
  }
  const back = (): void => go({ page: "overview" });
  const post = (body: unknown): Promise<Response> =>
    api.postJson(modelsPath, body, transport);
  async function checkLocal(): Promise<string> {
    try {
      if ((await post({ action: "check-local" })).ok)
        return "Model list reachable. Inference was not tested.";
    } catch {
      // Never expose a provider response.
      return "Could not reach the local runtime.";
    }
    return "Could not read the local model list.";
  }
  async function afterConnection(
    revision: number,
    message: string,
  ): Promise<void> {
    try {
      const response = await api.fetch(modelsPath, transport);
      if (!response.ok) throw new Error("Unavailable");
      const data = modelViewSchema.parse(await response.json());
      if (data.revision !== revision) {
        fail(conflict);
        return;
      }
      setView(data);
      if (step.page === "provider") back();
      move("tell", { kind: "ready", notice: message });
    } catch {
      // The account may already be saved. Do not replay it.
      fail(uncertain);
    }
  }
  const task =
    "role" in step
      ? view?.roles.find((item) => item.role === step.role)
      : undefined;
  const reviewing = step.page === "review" || step.page === "pending";
  const choices = { ...view?.choices };
  if (step.page === "review") {
    if (step.id) Object.assign(choices, { [step.role]: step.id });
    else delete choices[step.role];
  }
  const changed = view ? pendingTasks({ ...view, choices }) : [];
  const reviewTasks =
    task && !changed.includes(task) ? [task, ...changed] : changed;
  const rebuild =
    !!view?.index && changed.some((item) => item.role === "embeddingModel");
  const disabled =
    busy || hasFailed || !view?.writable || !window.isSecureContext;
  async function apply(now: boolean): Promise<void> {
    if (!view || disabled || requested.current) return;
    requested.current = true;
    move("start", { kind: "busy", notice: "" });
    const finish = (told: string): void =>
      move("finish", { kind: "ready", notice: told });
    try {
      let saved = view;
      if (step.page === "review") {
        const embedding = view.roles.find(
          (item) => item.role === "embeddingModel",
        );
        const response = await post({
          revision: view.revision,
          choices: modelChoicesSchema.parse(choices),
          ...(rebuild && {
            confirmRebuild: choices.embeddingModel ?? embedding?.fallback,
          }),
        });
        if (!response.ok) {
          fail(
            response.status === 409
              ? conflict
              : response.status === 422
                ? "A model is no longer available. Reload to check your options."
                : uncertain,
          );
          return;
        }
        saved = modelViewSchema.parse(await response.json());
        setView(saved);
      }
      back();
      if (!saved.pending) {
        finish("Saved. No restart needed.");
        return;
      }
      if (!now || !saved.canRestart) {
        finish("");
        return;
      }
      const response = await post({
        action: "restart",
        revision: saved.revision,
      });
      if (response.status === 423) {
        finish(
          "Saved. The Brain is busy with a job or indexing. Try applying again when it finishes.",
        );
        return;
      }
      if (response.status !== 202) {
        fail(response.status === 409 ? conflict : uncertain);
        return;
      }
      move("restart", { kind: "restarting" });
    } catch {
      // No automatic retries on ambiguous writes.
      fail(uncertain);
    } finally {
      requested.current = false;
    }
  }
  function row(data: ModelView, item: Task): ReactElement {
    const { role, running, fallback, options } = item;
    const next = data.choices[role] ?? fallback;
    return (
      <section key={role} className={css("", models.task)}>
        <h2 className={css("", models.title)}>{labels[role]}</h2>
        <div className={css("", models.current)}>
          {display(data, role, running)}
        </div>
        <div className={css("", models.change)}>
          {options.length || item.discover?.length ? (
            <Button
              variant="outline"
              aria-label={`Change ${labels[role]}`}
              disabled={disabled}
              onClick={() => go({ page: "pick", role })}
            >
              Change
            </Button>
          ) : (
            <span className={detail}>Managed</span>
          )}
        </div>
        <div className={css("", models.wide)}>
          {next !== running && (
            <strong className={css("", models.choice)}>
              After restart: {display(data, role, next)}
            </strong>
          )}
          {role === "embeddingModel" ? (
            <IndexProgress index={data.index} />
          ) : (
            <span className={detail}>{hints[role]}</span>
          )}
        </div>
      </section>
    );
  }
  const title =
    step.page === "provider"
      ? "AI providers"
      : task
        ? labels[task.role]
        : step.page === "pending"
          ? "Apply saved changes"
          : "AI & models";
  return (
    <div className={css("", styles.connectionPage, headStyles.inset)}>
      <div ref={top} tabIndex={-1}>
        <StudioPageHead
          model={{
            access: studioAccessRequirement("admin"),
            title,
            totals: [],
          }}
          intro={
            step.page === "provider"
              ? "Manage a shared provider for this Brain."
              : task && view
                ? `Running now: ${display(view, task.role, task.running)}`
                : reviewing
                  ? "Review what will change for everyone."
                  : "The models this Brain is using now."
          }
        />
      </div>
      {work.kind === "failed" ? (
        <div
          role="alert"
          className={css("", styles.feedback, styles.feedbackError)}
        >
          {work.error}{" "}
          <Button variant="link" onClick={() => window.location.reload()}>
            Reload
          </Button>
        </div>
      ) : restarting ? (
        <p className={css("", models.pending)} role="status">
          Restarting the Brain… This page will reconnect automatically.
        </p>
      ) : (
        <>
          {notice && (
            <p role="status" className={detail}>
              {notice}
            </p>
          )}
          {!view ? (
            <p role="status">Loading models…</p>
          ) : step.page === "overview" ? (
            <>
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
              {view.pending && (
                <section className={css("", models.pending)}>
                  <strong>Saved, not running yet</strong>
                  <span className={detail}>
                    {changed.length
                      ? changed.map((item) => labels[item.role]).join(" · ")
                      : "Model or credential settings"}{" "}
                    ·{" "}
                    {view.canRestart
                      ? "A brief restart will apply all saved changes."
                      : "Ask the operator to restart the Brain and worker together."}
                  </span>
                  {view.canRestart && (
                    <Button
                      className={css("", models.back)}
                      disabled={disabled}
                      onClick={() => go({ page: "pending" })}
                    >
                      Review and apply
                    </Button>
                  )}
                </section>
              )}
              {view.roles
                .filter((item) => !advanced.includes(item.role))
                .map((item) => row(view, item))}
              <details
                open={expanded}
                onToggle={(e) => setExpanded(e.currentTarget.open)}
              >
                <summary className={css("", styles.disclosure)}>
                  Advanced settings
                </summary>
                {view.roles
                  .filter((item) => advanced.includes(item.role))
                  .map((item) => row(view, item))}
              </details>
              {view.providers.length > 0 && (
                <details
                  open={providersOpen}
                  onToggle={(event) =>
                    setProvidersOpen(event.currentTarget.open)
                  }
                >
                  <summary className={css("", styles.disclosure)}>
                    Manage AI providers
                  </summary>
                  <ModelProviders
                    view={view}
                    disabled={disabled}
                    manage={(provider) => go({ page: "provider", provider })}
                  />
                  {view.providers.some((p) => p.id === "local") && (
                    <div>
                      <Button
                        variant="link"
                        disabled={busy || !window.isSecureContext}
                        onClick={async () => {
                          move("start", { kind: "busy", notice });
                          setLocal(await checkLocal());
                          move("finish", { kind: "ready", notice });
                        }}
                      >
                        Check local runtime
                      </Button>
                      <span className={detail} role="status">
                        {local}
                      </span>
                    </div>
                  )}
                </details>
              )}
            </>
          ) : step.page === "provider" ? (
            <ModelProviderEditor
              provider={step.provider}
              view={view}
              types={types}
              back={back}
              onSaved={afterConnection}
            />
          ) : step.page === "pick" && task ? (
            <ModelPicker
              task={task}
              view={view}
              types={types}
              onSaved={afterConnection}
              select={(id) => go({ page: "review", role: task.role, id })}
              back={back}
            />
          ) : (
            reviewing && (
              <section className={css("", styles.section, styles.stack)}>
                <h2 className={css("", models.title)}>
                  {rebuild ? "Rebuild the search index?" : "Review changes"}
                </h2>
                {reviewTasks.map((item) => {
                  const id = choices[item.role] ?? item.fallback;
                  return (
                    <div key={item.role} className={css("", styles.field)}>
                      <span className={detail}>
                        {labels[item.role]}
                        {!choices[item.role] ? " · Operator setting" : ""}
                      </span>
                      <strong className={css("", models.current)}>
                        {display(view, item.role, id)}
                      </strong>
                      {id && item.role !== "reasoningEffort" && (
                        <span className={detail}>{id}</span>
                      )}
                      <span className={detail}>{exposure(view, item, id)}</span>
                    </div>
                  );
                })}
                {!reviewTasks.length && (
                  <p>Apply the saved model or provider settings.</p>
                )}
                {rebuild && (
                  <div className={css("", models.pending)}>
                    All {view.index?.embeddableEntities} items will be
                    reprocessed. Chat waits for indexing. Switching back also
                    requires a full rebuild.
                  </div>
                )}
                <span className={detail}>
                  {view.canRestart
                    ? "Applying restarts the Brain for everyone and may interrupt conversations. Save for later to wait until the next restart."
                    : "Saved changes take effect after the operator restarts the Brain and worker together."}
                </span>
                <div className={css("", styles.actions)}>
                  {view.canRestart && (
                    <Button
                      variant="primary"
                      disabled={disabled}
                      onClick={() => void apply(true)}
                    >
                      {rebuild ? "Apply and rebuild now" : "Apply now"}
                    </Button>
                  )}
                  {step.page === "review" && (
                    <Button
                      variant={view.canRestart ? "outline" : "primary"}
                      disabled={disabled}
                      onClick={() => void apply(false)}
                    >
                      {rebuild
                        ? "Save and rebuild on restart"
                        : view.canRestart
                          ? "Save for later"
                          : "Save changes"}
                    </Button>
                  )}
                  <Button variant="link" disabled={busy} onClick={back}>
                    Cancel
                  </Button>
                </div>
              </section>
            )
          )}
        </>
      )}
    </div>
  );
}
