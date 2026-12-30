/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import {
  connectionPath,
  connectionViewSchema,
  readConnectionSetup,
  type ConnectionType,
  type ConnectionView,
  type ConnectionInstance,
} from "@brains/contracts/owner-connection";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { useStudioApi } from "./studio-api-context";
import {
  accountClass as css,
  accountStyles as styles,
} from "./studio-account.styles";
import { StudioPageHead, studioAccessRequirement } from "./studio-page-head";
import { headStyles } from "./studio-page-head.styles";
import { ManagedConnection } from "./managed-connection";

const statuses = {
  saved: "Saved",
  started: "Listener started",
  paused: "Paused",
  stopped: "Needs attention",
  blocked: "Blocked by policy",
};
/** How soon a status that is still changing is asked again. */
const STATUS_AGAIN_MS = 3_000;
function restriction(
  view: ConnectionView | null | undefined,
): string | undefined {
  if (!window.isSecureContext)
    return "Open Studio over HTTPS or localhost to manage credentials.";
  if (view === undefined) return "Checking settings…";
  if (view?.management === "operator")
    return "The operator manages this service. Ask them to make changes.";
  if (view?.management === "refused")
    return view.prerequisite ?? "You can't connect this service.";
  if (view?.management === "missing-key")
    return "Ask the operator to set up the Brain encryption key.";
  if (!view || view.management === "unavailable")
    return "Settings unavailable. Check the encryption key and reload.";
  return undefined;
}
interface Selection {
  type: ConnectionType;
  view: ConnectionView;
  instance?: ConnectionInstance;
  prefill?: Record<string, string>;
}
export default function StudioConnections({
  types,
  search = "",
}: {
  types: readonly ConnectionType[];
  /** The page's query, which may ask for one connection's form. */
  search?: string;
}): ReactElement {
  const api = useStudioApi();
  const [views, setViews] = useState<Record<string, ConnectionView | null>>({});
  const [catalog, setCatalog] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [selection, setSelection] = useState<Selection>();
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    for (const type of types) {
      const update = (view: ConnectionView | null): void => {
        if (!controller.signal.aborted)
          setViews((previous) => ({ ...previous, [type.id]: view }));
      };
      void api
        .fetch(connectionPath(type.id), {
          mode: "same-origin",
          cache: "no-store",
          redirect: "error",
          signal: controller.signal,
        })
        .then(async (result) => {
          if (!result.ok) throw new Error("Unavailable");
          update(connectionViewSchema.parse(await result.json()));
        })
        .catch(() => update(null));
    }
    return (): void => controller.abort();
  }, [api, types, refresh]);
  // One that is still syncing says so only until it is done.
  const waits = Object.values(views).some((view) =>
    view?.instances.some(({ status }) => status?.pending),
  );
  useEffect(() => {
    if (!waits || selection) return;
    const timer = setTimeout(() => setRefresh((n) => n + 1), STATUS_AGAIN_MS);
    return (): void => clearTimeout(timer);
  }, [waits, selection, views]);
  // A link opens its form once; going back shows the list as usual.
  const linked = useRef<string>(undefined);
  useEffect(() => {
    const setup = readConnectionSetup(search, types);
    const view = setup && views[setup.type.id];
    if (!setup || !view || linked.current === search) return;
    linked.current = search;
    if (restriction(view)) return;
    const { type, values } = setup;
    const [instance] = view.instances;
    // A link never proposes changes to a connection that is already there.
    if (view.instances.length < type.limit)
      setSelection({ type, view, prefill: values });
    else if (type.limit === 1 && instance)
      setSelection({ type, view, instance });
  }, [search, types, views]);
  const accounts = types.flatMap((type) =>
    (views[type.id]?.instances ?? []).map((instance) => ({ type, instance })),
  );
  const pending = types.some((type) => views[type.id] === undefined);
  const groups = [...new Set(types.map((type) => type.group))].sort();
  function open(next: Omit<Selection, "view">): void {
    const view = views[next.type.id];
    if (!view || restriction(view)) return;
    setNotice("");
    // Pin the revision displayed by the form even if the inventory refreshes.
    setSelection({ ...next, view });
  }
  return (
    <div className={css("", styles.connectionPage, headStyles.inset)}>
      <StudioPageHead
        model={{
          access: studioAccessRequirement("admin"),
          title: selection
            ? (selection.instance?.name ?? selection.type.title)
            : catalog
              ? "Add connection"
              : "Connections",
          totals: [],
        }}
        intro={
          selection
            ? selection.type.description
            : catalog
              ? "Choose a service to share with this Brain. Only services available on this installation are listed."
              : "Manage shared accounts and choose which services this Brain can use on your team’s behalf."
        }
      />
      {selection ? (
        <ManagedConnection
          key={`${selection.type.id}:${selection.instance?.id ?? "new"}`}
          type={selection.type}
          instance={selection.instance}
          view={selection.view}
          prefill={selection.prefill}
          onBack={() => setSelection(undefined)}
          onSaved={(view, message) => {
            // Related accounts can share a single settings revision.
            setViews({ [selection.type.id]: view });
            if (types.length > 1) setRefresh((n) => n + 1);
            setSelection(undefined);
            setCatalog(false);
            setNotice(message);
          }}
        />
      ) : catalog ? (
        <>
          <div className={css("", styles.actions)}>
            <Button variant="link" onClick={() => setCatalog(false)}>
              ← Connections
            </Button>
          </div>
          {groups.map((group) => (
            <section key={group} className={css("", styles.section)}>
              <h2 className={css("", styles.subTitle)}>{group}</h2>
              {types
                .filter((type) => type.group === group)
                .map((type) => {
                  const view = views[type.id];
                  const count = view?.instances.length ?? 0;
                  const unavailable =
                    restriction(view) ??
                    (count >= type.limit
                      ? type.limit === 1
                        ? "Already added. Manage it in Connections."
                        : "Connection limit reached."
                      : undefined);
                  return (
                    <div className={css("", styles.row)} key={type.id}>
                      <div className={css("", styles.rowWhat)}>
                        <strong className={css("", styles.rowName)}>
                          {type.title}
                        </strong>
                        <span className={css("", styles.rowDetail)}>
                          {type.description}
                        </span>
                        <span className={css("", styles.rowDetail)}>
                          {unavailable ??
                            (type.limit === 1
                              ? "One per Brain"
                              : `${count} of ${type.limit} added`)}
                        </span>
                      </div>
                      {!unavailable && (
                        <Button
                          variant="outline"
                          aria-label={`Add ${type.title}`}
                          onClick={() => open({ type })}
                        >
                          {count ? "Add another" : "Add"}
                        </Button>
                      )}
                    </div>
                  );
                })}
            </section>
          ))}
        </>
      ) : (
        <>
          {notice && (
            <p role="status" className={css("", styles.feedback)}>
              {notice}
            </p>
          )}
          {!accounts.length &&
            !pending &&
            !types.some(
              (type) =>
                !views[type.id] || views[type.id]?.management !== "owner",
            ) && (
              <h2 className={css("", styles.empty)}>No shared accounts yet</h2>
            )}
          <div className={css("", styles.actions)}>
            <Button
              variant="primary"
              onClick={() => {
                setNotice("");
                setCatalog(true);
              }}
            >
              + Add connection
            </Button>
          </div>
          {pending && (
            <p role="status" className={css("", styles.note)}>
              Checking connections…
            </p>
          )}
          {accounts.length > 0 && (
            <div className={css("", styles.rows)}>
              {accounts.map(({ type, instance }) => {
                const reason = restriction(views[type.id]);
                const title = instance.name ?? type.title;
                return (
                  <div
                    className={css("", styles.row)}
                    key={`${type.id}:${instance.id}`}
                  >
                    <div className={css("", styles.rowWhat)}>
                      <strong className={css("", styles.rowName)}>
                        {title}
                      </strong>
                      <span className={css("", styles.rowDetail)}>
                        {instance.name ? `${type.title} · ` : ""}
                        {instance.identity}
                      </span>
                      <span
                        className={css(
                          "",
                          (instance.status?.ok ?? instance.state === "started")
                            ? styles.here
                            : styles.role,
                        )}
                      >
                        {instance.status?.text ?? statuses[instance.state]}
                      </span>
                      {reason && (
                        <span className={css("", styles.rowDetail)}>
                          {reason}
                        </span>
                      )}
                    </div>
                    {!reason && (
                      <Button
                        variant="outline"
                        aria-label={`Manage ${title}`}
                        onClick={() => open({ type, instance })}
                      >
                        Manage
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {types.map((type) => {
            const view = views[type.id];
            if (view === undefined || view?.instances.length) return null;
            const reason = restriction(view);
            return reason ? (
              <p className={css("", styles.note)} key={type.id}>
                <strong>{type.title}</strong> · {reason}
              </p>
            ) : null;
          })}
        </>
      )}
    </div>
  );
}
