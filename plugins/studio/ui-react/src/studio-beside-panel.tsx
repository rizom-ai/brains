/** @jsxImportSource react */
import { Dialog, DialogTitle } from "@brains/app-ui-react";
import { Dialog as DialogPrimitive, VisuallyHidden } from "radix-ui";
import type { ComponentPropsWithoutRef, ReactElement, RefObject } from "react";
import { useTabletLayout } from "./use-phone-layout";

/** The panel is a sidebar on a wide screen. When it covers the editor,
 * tabbing must stay inside it until the reader dismisses it. */
export function StudioBesidePanel({
  ref,
  inactive,
  onDismiss,
  children,
  ...props
}: ComponentPropsWithoutRef<"aside"> & {
  "aria-label": string;
  ref?: RefObject<HTMLElement | null>;
  inactive?: boolean | undefined;
  onDismiss: () => void;
}): ReactElement {
  if (!useTabletLayout() || inactive)
    return (
      <aside ref={ref} {...props}>
        {children}
      </aside>
    );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onDismiss();
      }}
    >
      <DialogPrimitive.Content
        {...props}
        ref={(node) => {
          if (ref) ref.current = node;
        }}
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          // usePanelFocus waits for the composer and remembers its opener.
          if (
            ref &&
            document.activeElement?.matches(
              "[data-studio-ask-toggle], [data-studio-comments-toggle], [data-studio-editor] *",
            )
          )
            event.preventDefault();
        }}
      >
        <VisuallyHidden.Root asChild>
          <DialogTitle>{props["aria-label"]}</DialogTitle>
        </VisuallyHidden.Root>
        {children}
      </DialogPrimitive.Content>
    </Dialog>
  );
}
