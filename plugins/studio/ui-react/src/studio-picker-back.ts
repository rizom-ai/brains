import { useEffect } from "react";

const PICKER_BACK = "studio:picker-back";

/** Let the router consume a Back only when a picker actually dismisses. */
export function dismissStudioPicker(): boolean {
  return !window.dispatchEvent(new Event(PICKER_BACK, { cancelable: true }));
}

export function usePickerBack(open: boolean, dismiss: () => void): void {
  useEffect(() => {
    if (!open) return;
    const close = (event: Event): void => {
      event.preventDefault();
      dismiss();
    };
    window.addEventListener(PICKER_BACK, close);
    return (): void => window.removeEventListener(PICKER_BACK, close);
  }, [open, dismiss]);
}
