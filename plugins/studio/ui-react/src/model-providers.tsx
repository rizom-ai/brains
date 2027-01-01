/** @jsxImportSource react */
import { StudioStatus } from "./studio-status";
import { Button, useAction } from "@brains/app-ui-react";
import {
  connectionPath,
  connectionViewSchema,
  type ConnectionType,
  type ConnectionView,
} from "@brains/contracts/owner-connection";
import type { ModelView } from "@brains/contracts/owner-models";
import { useEffect, type ReactElement } from "react";
import { ManagedConnection } from "./managed-connection";
import {
  accountStyles as styles,
  accountClass as css,
} from "./studio-account.styles";
import { useStudioApi } from "./studio-api-context";

const accessLabels = {
  operator: "Managed by your operator",
  owner: "Key saved",
  missing: "Not connected",
  paused: "Paused",
};
export function ModelProviders({
  view,
  manage,
  disabled,
}: {
  view: ModelView;
  manage: (id: string) => void;
  disabled: boolean;
}): ReactElement {
  return (
    <div className={css("", styles.rows)}>
      {view.providers.map(({ id, label, access }) => (
        <div className={css("", styles.row)} key={id}>
          <div className={css("", styles.rowWhat)}>
            <span className={css("", styles.rowName)}>{label}</span>
            <span className={css("", styles.rowDetail)}>
              {accessLabels[access]}
            </span>
          </div>
          {access !== "operator" && (
            <Button
              variant="outline"
              aria-label={`${access === "missing" ? "Connect" : "Manage"} ${label}`}
              disabled={disabled}
              onClick={() => manage(id)}
            >
              {access === "missing" ? "Connect" : "Manage"}
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}

const unopened =
  "Could not open this provider. Reload to check the latest settings.";
export function ModelProviderEditor({
  provider,
  view,
  types,
  back,
  onSaved,
  fromPicker = false,
}: {
  provider: string;
  view: ModelView;
  types: readonly ConnectionType[];
  back: () => void;
  onSaved: (revision: number, message: string) => Promise<void>;
  fromPicker?: boolean;
}): ReactElement {
  const api = useStudioApi();
  const type = types.find((entry) => entry.id === `ai-${provider}`);
  /** Ends with the account as it is kept, and runs again once that is saved. */
  const opening = useAction<ConnectionView, string>();
  const { state, failure, run, forget } = opening;
  useEffect(() => {
    if (!type) return;
    const controller = new AbortController();
    void run(
      async () => {
        const response = await api.fetch(connectionPath(type.id), {
          mode: "same-origin",
          redirect: "error",
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Unavailable");
        const next = connectionViewSchema.parse(await response.json());
        if (next.management !== "owner" || next.revision !== view.revision)
          throw new Error("Stale account");
        return { done: next };
      },
      // Never expose credential or storage errors.
      { failed: unopened },
    );
    return (): void => {
      controller.abort();
      forget();
    };
  }, [api, type, view.revision, run, forget]);
  const backLabel = fromPicker ? "Model list" : "Models";
  if (!type || failure)
    return (
      <>
        <Button variant="link" onClick={back}>
          ← {backLabel}
        </Button>
        <StudioStatus tone="error" placement="section">
          {unopened}
        </StudioStatus>
      </>
    );
  if (state.kind !== "done")
    return (
      <StudioStatus tone="busy" placement="section">
        Loading provider…
      </StudioStatus>
    );
  const account = state.said;
  return (
    <ManagedConnection
      type={type}
      view={account}
      instance={account.instances[0]}
      inlineSetup={fromPicker || !account.instances.length}
      backLabel={backLabel}
      onBack={back}
      onSaved={(next, message) =>
        void run(() => onSaved(next.revision, message), { failed: unopened })
      }
    />
  );
}
