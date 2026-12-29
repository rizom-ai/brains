import * as p from "@clack/prompts";
import type { VaultIo } from "../commands/vault-io";
import type { VaultLogin } from "./vault-credentials";
import { isInteractive } from "./init-prompts";

/** `brain vault` on the person's terminal, or with nobody to ask. */
export function terminalVaultIo(): VaultIo {
  const interactive = isInteractive();
  return {
    interactive,
    out: (line): void => console.log(line),
    confirm: async (message, signal, initial): Promise<boolean> => {
      if (!interactive) return false;
      const answer = await p.confirm({
        message,
        initialValue: initial ?? false,
        ...(signal ? { signal } : {}),
      });
      // Cancelled with Ctrl+C: a no, so nothing is changed.
      return !p.isCancel(answer) && answer;
    },
    askLogin: async (origin): Promise<VaultLogin | undefined> => {
      if (!interactive) return undefined;
      p.note(
        `Create an app password in ${origin}/studio, on the Drive section of your account, with "may save changes".`,
      );
      const username = await p.text({ message: "App password username" });
      if (p.isCancel(username) || username.trim() === "") return undefined;
      const password = await p.password({ message: "App password" });
      if (p.isCancel(password) || password === "") return undefined;
      return { username: username.trim(), password };
    },
  };
}
