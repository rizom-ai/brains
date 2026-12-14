/** @jsxImportSource react */
import { Button, ConfirmDialog } from "@brains/app-ui-react";
import {
  capabilityPath,
  capabilityViewSchema,
  type CapabilityId,
  type CapabilityView,
  type CapabilityChange,
} from "@brains/contracts/owner-capability";
import { useState, useEffect, type ReactElement } from "react";
import { useStudioApi } from "./studio-api-context";
import {
  accountStyles as styles,
  accountClass as css,
} from "./studio-account.styles";
import { StudioPageHead, studioAccessRequirement } from "./studio-page-head";
import { headStyles } from "./studio-page-head.styles";

const descriptions = {
  "topic-extraction": {
    title: "Topic discovery",
    effect: "Find recurring themes across eligible entries.",
    resume:
      "The next eligible edit or restart can catch up on earlier content.",
  },
  "faq-capture": {
    title: "FAQ drafts",
    effect: "Save reusable answers from public chats as FAQ drafts.",
    resume:
      "Only new replies trigger capture. Published answers and duplicate checks stay available while paused.",
  },
  "channel-pickup": {
    title: "Shared space memory",
    effect: "Pick up decisions and action items from shared conversations.",
    resume:
      "Chat recording and pending notices continue while paused. The next message or catch-up can include messages from the pause.",
  },
};
const pause =
  "Work already running can finish. Jobs that start while paused skip this step. No content is deleted.";
function Capability({ id }: { id: CapabilityId }): ReactElement {
  const api = useStudioApi();
  const path = capabilityPath(id);
  const { title, effect, resume } = descriptions[id];
  const [view, setView] = useState<CapabilityView>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState(false);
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
        if (!controller.signal.aborted) setView(data);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError(
            "Could not read the policy. Check the encryption key and reload.",
          );
      });
    return (): void => controller.abort();
  }, [api, path]);
  async function apply(input: CapabilityChange): Promise<void> {
    setPending(true);
    try {
      const result = await api.fetch(path, {
        method: "POST",
        mode: "same-origin",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (result.status === 409) {
        setError(
          "Another admin changed this setting. Reload to see the current policy.",
        );
        return;
      }
      if (!result.ok) throw new Error("Change not confirmed");
      setView(capabilityViewSchema.parse(await result.json()));
    } catch {
      // Never retry an ambiguous write or show an untrusted error body.
      setError(
        "Could not confirm the change. Reload to check the saved policy.",
      );
    } finally {
      setConfirm(false);
      setPending(false);
    }
  }
  const action = view?.enabled ? "Pause" : "Enable";
  const label = `${action} ${id === "faq-capture" ? title : title.toLowerCase()}`;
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
      <h2 id={`title-${id}`} className={css("", styles.subTitle)}>
        {title}{" "}
        <span
          role="status"
          className={css("", status === "Enabled" ? styles.here : styles.role)}
        >
          {status}
        </span>
      </h2>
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
              onClick={() => setConfirm(true)}
            >
              {label}
            </Button>
          </div>
        )
      )}
      {confirm && view && (
        <ConfirmDialog
          titleId={`change-${id}`}
          title={`${label}?`}
          mark="!"
          pending={pending}
          confirmLabel={action}
          cancelLabel="Cancel"
          onCancel={() => setConfirm(false)}
          onConfirm={() =>
            void apply({
              action: view.enabled ? "pause" : "enable",
              revision: view.revision,
            })
          }
        >
          <p>
            {view.enabled
              ? pause
              : "New work uses the Brain’s configured AI model and can incur charges."}{" "}
            {resume}
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}
export default function StudioCapabilities({
  ids,
}: {
  ids: readonly CapabilityId[];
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
      {ids.map((id) => (
        <Capability id={id} key={id} />
      ))}
    </div>
  );
}
