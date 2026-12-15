/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import {
  connectionPath,
  connectionViewSchema,
  type ConnectionType,
  type ConnectionView,
} from "@brains/contracts/owner-connection";
import type { ModelView } from "@brains/contracts/owner-models";
import { useEffect, useState, type ReactElement } from "react";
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
  const [account, setAccount] = useState<ConnectionView>();
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!type) return;
    const controller = new AbortController();
    const load = async (): Promise<void> => {
      try {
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
        if (!controller.signal.aborted) setAccount(next);
      } catch {
        // Never expose credential or storage errors.
        if (!controller.signal.aborted) setFailed(true);
      }
    };
    void load();
    return (): void => controller.abort();
  }, [api, type, view.revision]);
  const backLabel = fromPicker ? "Model list" : "Models";
  if (!type || failed)
    return (
      <>
        <Button variant="link" onClick={back}>
          ← {backLabel}
        </Button>
        <p role="alert">
          Could not open this provider. Reload to check the latest settings.
        </p>
      </>
    );
  if (!account || saving) return <p role="status">Loading provider…</p>;
  return (
    <ManagedConnection
      type={type}
      view={account}
      instance={account.instances[0]}
      inlineSetup={fromPicker || !account.instances.length}
      backLabel={backLabel}
      onBack={back}
      onSaved={(next, message) => {
        setSaving(true);
        void onSaved(next.revision, message);
      }}
    />
  );
}
