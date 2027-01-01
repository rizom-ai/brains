/** @jsxImportSource react */
import {
  useEffect,
  useState,
  type ComponentType,
  type ReactElement,
} from "react";
import { StudioAppStatus } from "./app-view";
import type { StudioChatWorkspaceProps } from "./studio-chat-workspace";
import {
  loadStudioWorkspace,
  StudioWorkspaceLoadRecovery,
} from "./studio-workspace-load";

// Start the session reads as soon as the chunk arrives. A second Suspense
// reveal after navigation can hold back mounting Chat for another 300ms.
export function LazyStudioChatWorkspace(
  props: StudioChatWorkspaceProps,
): ReactElement {
  const [Chat, setChat] = useState<ComponentType<StudioChatWorkspaceProps>>();
  useEffect(() => {
    let active = true;
    void loadStudioWorkspace<StudioChatWorkspaceProps>(
      async () => {
        const module = await import("./studio-chat-workspace");
        return { default: module.StudioChatWorkspace };
      },
      () => (
        <StudioAppStatus message="Chat could not open.">
          <StudioWorkspaceLoadRecovery />
        </StudioAppStatus>
      ),
    ).then((loaded) => {
      if (active) setChat(() => loaded.default);
    });
    return (): void => {
      active = false;
    };
  }, []);
  return Chat ? (
    <Chat {...props} />
  ) : (
    <StudioAppStatus busy message="Loading Chat…" />
  );
}
