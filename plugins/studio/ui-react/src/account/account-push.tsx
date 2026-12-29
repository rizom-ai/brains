/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import { z } from "@brains/utils/zod";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { normalizeStudioBasePath } from "../../../src/studio-paths";
import type { StudioApi } from "../api";
import { useStudioApi } from "../studio-api-context";
import { AccountRow } from "./account-primitives";
import { accountClass, accountStyles } from "../studio-account.styles";
import { clearStudioBadge } from "../studio-install";

const statusSchema = z.object({
  available: z.literal(true),
  enabled: z.boolean(),
  publicKey: z.string(),
  inbox: z.boolean(),
  approvals: z.boolean(),
});
type Settings = z.output<typeof statusSchema> & {
  registration: ServiceWorkerRegistration;
};

async function post(
  api: StudioApi,
  base: string,
  body: unknown,
): Promise<unknown> {
  const response = await api.postJson(`${base}/api/push`, body, {
    credentials: "same-origin",
    redirect: "error",
  });
  if (!response.ok) throw new Error("Could not update notifications");
  return response.json();
}

async function settings(
  api: StudioApi,
  base: string,
): Promise<Settings | undefined> {
  if (
    !base ||
    !window.isSecureContext ||
    !("Notification" in window) ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  )
    return;
  const scope = new URL(base, window.location.origin);
  const registration = await navigator.serviceWorker.getRegistration(
    scope.href,
  );
  // getRegistration may return the public site's broader root registration.
  if (
    registration?.scope !== scope.href ||
    registration.active?.scriptURL !== `${scope.href}/sw.js`
  )
    return;
  const manager = registration.pushManager;
  const subscription = await manager.getSubscription();
  const result = statusSchema.safeParse(
    await post(api, base, {
      action: "status",
      endpoint: subscription?.endpoint ?? null,
    }),
  );
  if (result.success) return { ...result.data, registration };
  return undefined;
}

/** A waiting update must not take over an open editor. Ask the active worker
 * before sending a category an older worker would silently ignore. */
function TestNotification({
  registration,
  base,
  onUnavailable,
}: {
  registration: ServiceWorkerRegistration;
  base: string;
  onUnavailable: () => void;
}): ReactElement {
  const api = useStudioApi();
  const [ready, setReady] = useState<boolean>();
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string>();
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    const { port1, port2 } = new MessageChannel();
    const timeout = setTimeout(() => setReady(false), 3000);
    port1.onmessage = (event): void => {
      clearTimeout(timeout);
      setReady(event.data === true);
    };
    try {
      registration.active?.postMessage("studio:can-test-push", [port2]);
    } catch {
      // The active worker can become redundant during an update.
      setReady(false);
    }
    return (): void => {
      active.current = false;
      clearTimeout(timeout);
      port1.close();
    };
  }, [registration]);

  const send = async (): Promise<void> => {
    setSending(true);
    const stillActive = (): boolean => active.current;
    try {
      const subscription = await registration.pushManager.getSubscription();
      if (!stillActive()) return;
      if (!subscription) return onUnavailable();
      setMessage("Sending in five seconds. Go to your Home Screen now.");
      const response = await api.postJson(
        `${base}/api/push`,
        { action: "test", endpoint: subscription.endpoint },
        { credentials: "same-origin", redirect: "error", keepalive: true },
      );
      // The user can turn off (and re-enable) reminders during the delay.
      if (!stillActive()) return;
      if (response.status === 409) return onUnavailable();
      if (response.status === 429) {
        setMessage("Wait 30 seconds before sending another test.");
        return;
      }
      if (!response.ok) throw new Error("Test not confirmed");
      z.object({ accepted: z.literal(true) }).parse(await response.json());
      setMessage(
        "Push service accepted the test. Check this device for the notification.",
      );
    } catch {
      // A lost response does not mean the test failed. Never repeat the send.
      setMessage(
        "Studio couldn’t confirm the test. Check this device before trying again.",
      );
    } finally {
      setSending(false);
    }
  };
  return (
    <div className={accountClass("", accountStyles.actions)}>
      <Button
        type="button"
        variant="outline"
        xstyle={[accountStyles.phoneWide, accountStyles.pushButton]}
        disabled={!ready || sending}
        onClick={() => void send()}
      >
        Send test notification
      </Button>
      <span
        role="status"
        className={accountClass(
          "",
          accountStyles.rowDetail,
          accountStyles.pushStatus,
        )}
      >
        {ready === false
          ? "Save your work, close all Studio windows and reopen Studio to test notifications."
          : (message ??
            "Studio sends the test only to this device after five seconds.")}
      </span>
    </div>
  );
}

/** Permission is requested only from the click, never when Account opens. */
export function useAccountPush(
  studioPath: string,
  allowed: boolean,
):
  | {
      summary: string;
      control: ReactElement;
    }
  | undefined {
  const api = useStudioApi();
  const base = normalizeStudioBasePath(studioPath);
  const [state, setState] = useState<Settings>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (!allowed) return;
    let active = true;
    void settings(api, base)
      .then((value) => {
        if (active) setState(value);
      })
      .catch(() => {
        // Without a usable registration and server key there is no switch to offer.
        if (active) setState(undefined);
      });
    return (): void => {
      active = false;
    };
  }, [api, base, allowed]);
  if (!allowed || !state) return;
  const { enabled, registration, publicKey } = state;
  const manager = registration.pushManager;
  const blocked = !enabled && Notification.permission === "denied";
  const topics =
    state.inbox && state.approvals
      ? "Inbox items and Chat approvals"
      : state.inbox
        ? "Inbox items"
        : "Chat approvals";
  const change = async (): Promise<void> => {
    setBusy(true);
    setError(undefined);
    try {
      if (enabled) {
        z.object({ enabled: z.literal(false) }).parse(
          await post(api, base, { action: "disable" }),
        );
        setState({ ...state, enabled: false });
        void clearStudioBadge();
        await (await manager.getSubscription())?.unsubscribe();
      } else {
        if ((await Notification.requestPermission()) !== "granted") {
          setError(
            "Notifications are off. Allow notifications in your browser settings to turn them on.",
          );
          return;
        }
        const subscription = await manager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: publicKey,
        });
        const { endpoint, keys } = subscription.toJSON();
        z.object({ enabled: z.literal(true) }).parse(
          await post(api, base, {
            action: "enable",
            subscription: { endpoint, keys },
          }),
        );
        setState({ ...state, enabled: true });
      }
    } catch {
      // The browser or the server can refuse a subscription independently.
      setError("Could not update notifications. Reload Account and try again.");
    } finally {
      setBusy(false);
    }
  };
  const summary = busy
    ? "Updating…"
    : blocked
      ? "Blocked"
      : enabled
        ? "On"
        : "Off";
  return {
    summary,
    control: (
      <>
        <AccountRow
          name={`Reminders · ${summary}`}
          detail={
            blocked
              ? "Allow notifications in your browser settings to turn them on."
              : `${topics} from this Brain on this device. Previews hide the details.`
          }
          action={
            <Button
              type="button"
              variant="outline"
              aria-label={
                enabled
                  ? "Turn off Studio notifications"
                  : "Turn on Studio notifications"
              }
              xstyle={accountStyles.pushButton}
              aria-pressed={enabled}
              disabled={busy || blocked}
              onClick={() => void change()}
            >
              {busy ? "Updating…" : enabled ? "Turn off" : "Turn on"}
            </Button>
          }
        />
        {enabled && !busy && (
          <TestNotification
            registration={registration}
            base={base}
            onUnavailable={() => {
              setState({ ...state, enabled: false });
              setError(
                "Notifications are off on this device. Turn them on to test again.",
              );
            }}
          />
        )}
        {error ? <p role="alert">{error}</p> : null}
      </>
    ),
  };
}
