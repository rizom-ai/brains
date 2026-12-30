/** @jsxImportSource react */
import { stepped } from "@brains/utils/state-machine";
import { Button, ConfirmDialog } from "@brains/app-ui-react";
import {
  capabilityPath,
  capabilityViewSchema,
  type CapabilityChange,
  type CapabilityView,
} from "@brains/contracts/owner-capability";
import type { CapabilityType } from "@brains/contracts/owner-connection";
import { useState, useEffect, type ReactElement } from "react";
import { capabilityMachine, type CapabilityStage } from "./capability-machine";
import { useStudioApi } from "./studio-api-context";
import {
  accountStyles as styles,
  accountClass as css,
} from "./studio-account.styles";
import { StudioPageHead, studioAccessRequirement } from "./studio-page-head";
import { headStyles } from "./studio-page-head.styles";

const pause =
  "Work already running can finish. Jobs that start while paused skip this step. No content is deleted.";
function Capability({ type }: { type: CapabilityType }): ReactElement {
  const { id, title, description: effect, resume } = type;
  const api = useStudioApi();
  const path = capabilityPath(id);
  const [stage, setStage] = useState<CapabilityStage>({ kind: "loading" });
  const move = (
    step: Parameters<typeof capabilityMachine.next>[1],
    next: CapabilityStage,
  ): void =>
    setStage((current) => stepped(capabilityMachine, current, step, next));
  const view = "view" in stage ? stage.view : undefined;
  const error = stage.kind === "unknown" ? stage.error : "";
  const pending = stage.kind === "changing";
  useEffect(() => {
    const controller = new AbortController();
    void api
      .fetch(path, {
        cache: "no-store",
        redirect: "error",
        signal: controller.signal,
      })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unavailable");
        const data = capabilityViewSchema.parse(await response.json());
        if (!controller.signal.aborted)
          move("load", { kind: "ready", view: data });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          move("fail", {
            kind: "unknown",
            error:
              "Could not read the policy. Check the encryption key and reload.",
          });
      });
    return (): void => controller.abort();
  }, [api, path]);
  async function apply(policy: CapabilityView): Promise<void> {
    const input: CapabilityChange = {
      action: policy.enabled ? "pause" : "enable",
      revision: policy.revision,
    };
    const fail = (reason: string): void =>
      move("fail", { kind: "unknown", view: policy, error: reason });
    move("change", { kind: "changing", view: policy });
    try {
      const result = await api.postJson(path, input, {
        mode: "same-origin",
        redirect: "error",
      });
      if (result.status === 409) {
        fail(
          "Another admin changed this setting. Reload to see the current policy.",
        );
        return;
      }
      if (!result.ok) throw new Error("Change not confirmed");
      const changed = capabilityViewSchema.parse(await result.json());
      move("finish", { kind: "ready", view: changed });
    } catch {
      // Never retry an ambiguous write or show an untrusted error body.
      fail("Could not confirm the change. Reload to check the saved policy.");
    }
  }
  const action = view?.enabled ? "Pause" : "Enable";
  const label = `${action} ${title}`;
  const status = error
    ? "Unknown"
    : !view
      ? "Loading…"
      : view.prerequisite
        ? "Needs setup"
        : view.enabled
          ? "Enabled"
          : "Paused";
  const reason =
    view?.management === "operator"
      ? "Disabled by the operator."
      : view?.management === "missing-key"
        ? "Ask the operator to configure the Brain encryption key to make changes."
        : (view?.prerequisite ??
          (!window.isSecureContext
            ? "Open Studio over HTTPS or localhost."
            : undefined));
  return (
    <section
      className={css("", styles.section)}
      aria-labelledby={`title-${id}`}
    >
      <h3 id={`title-${id}`} className={css("", styles.subTitle)}>
        {title}{" "}
        <span
          role="status"
          className={css("", status === "Enabled" ? styles.here : styles.role)}
        >
          {status}
        </span>
      </h3>
      <p className={css("", styles.intro)}>
        {effect} {view?.scope}
      </p>
      <p className={css("", styles.rowDetail)}>{resume}</p>
      {error ? (
        <p
          role="alert"
          className={css("", styles.feedback, styles.feedbackError)}
        >
          {error}
        </p>
      ) : reason ? (
        <p className={css("", styles.note)}>{reason}</p>
      ) : (
        view && (
          <div className={css("", styles.actions)}>
            <Button
              disabled={pending}
              variant="outline"
              onClick={() => move("ask", { kind: "confirming", view })}
            >
              {label}
            </Button>
          </div>
        )
      )}
      {(stage.kind === "confirming" || stage.kind === "changing") && (
        <ConfirmDialog
          titleId={`change-${id}`}
          title={`${label}?`}
          mark="!"
          pending={pending}
          confirmLabel={action}
          cancelLabel="Cancel"
          onCancel={() => move("cancel", { kind: "ready", view: stage.view })}
          onConfirm={() => void apply(stage.view)}
        >
          <p>
            {stage.view.enabled
              ? (type.pause ?? pause)
              : "New work uses the Brain’s configured AI model and can incur charges."}{" "}
            {resume}
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}
export default function StudioCapabilities({
  types,
}: {
  types: readonly CapabilityType[];
}): ReactElement {
  return (
    <div className={css("", styles.connectionPage, headStyles.inset)}>
      <StudioPageHead
        model={{
          access: studioAccessRequirement("admin"),
          title: "Capabilities",
          totals: [],
        }}
        intro="Choose what this Brain does automatically. These controls apply to everyone. They don’t change access or install software."
      />
      {[...new Set(types.map((item) => item.group))].sort().map((group) => (
        <section key={group} className={css("", styles.section)}>
          <h2 className={css("", styles.sectionTitle)}>{group}</h2>
          {types
            .filter((item) => item.group === group)
            .map((type) => (
              <Capability type={type} key={type.id} />
            ))}
        </section>
      ))}
    </div>
  );
}
