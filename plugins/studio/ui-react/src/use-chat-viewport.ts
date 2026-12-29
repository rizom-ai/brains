import { useEffect, useRef, type RefObject } from "react";

/** Mobile browsers can pan and shrink just the visual viewport under the
 * keyboard. Don't size to a pinch zoom, or hide navigation on mere focus. */
export function useChatViewport(): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const shell = ref.current;
    const viewport = window.visualViewport;
    if (!shell || !viewport) return;
    const sync = (): void => {
      const keyboard =
        viewport.scale === 1 &&
        window.innerHeight - viewport.height > 100 &&
        (shell.hasAttribute("data-chat-keyboard") ||
          shell.querySelector(".studio-chat-message:focus") !== null);
      shell.toggleAttribute("data-chat-keyboard", keyboard);
      if (keyboard) {
        shell.style.setProperty("--chat-height", `${viewport.height}px`);
        shell.style.setProperty("--chat-offset", `${viewport.offsetTop}px`);
      } else {
        shell.style.removeProperty("--chat-height");
        shell.style.removeProperty("--chat-offset");
      }
    };
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    shell.addEventListener("focusin", sync);

    return (): void => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
      shell.removeEventListener("focusin", sync);
    };
  }, []);
  return ref;
}
