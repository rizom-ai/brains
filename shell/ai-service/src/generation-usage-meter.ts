import { AsyncLocalStorage } from "node:async_hooks";
import type { LanguageModelUsage } from "ai";
import type { GuestTurnSettlement } from "@brains/contracts/chat";
import {
  guestTurnSettlement,
  nothingCalled,
  openAiGuestPricing,
  sumGuestSettlements,
} from "./openai-guest-pricing";

const noUsage: LanguageModelUsage = {
  inputTokens: 0,
  inputTokenDetails: {
    noCacheTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
  },
  outputTokens: 0,
  outputTokenDetails: { textTokens: 0, reasoningTokens: 0 },
  totalTokens: 0,
};

interface GenerationCall {
  model: string | undefined;
  usage?: LanguageModelUsage;
}
interface Measurement {
  calls: GenerationCall[];
  controller: AbortController;
  signal: AbortSignal;
  active: boolean;
}

/** Host-owned accounting for auxiliary generation, separate from agent steps. */
export class GenerationUsageMeter {
  private readonly storage = new AsyncLocalStorage<Measurement>();

  public static createFresh(): GenerationUsageMeter {
    return new GenerationUsageMeter();
  }

  private constructor() {}

  /**
   * Register before calling the provider: a call that never finishes is
   * unknown, not free. One the provider refused finishes at no usage.
   */
  public begin(model: string | undefined):
    | {
        signal: AbortSignal;
        finish: (usage: LanguageModelUsage | "refused") => void;
      }
    | undefined {
    const scope = this.storage.getStore();
    if (!scope) return undefined;
    scope.signal.throwIfAborted();
    const call: GenerationCall = { model };
    scope.calls.push(call);
    return {
      signal: scope.signal,
      finish: (usage): void => {
        if (scope.active)
          call.usage = usage === "refused" ? noUsage : structuredClone(usage);
      },
    };
  }

  public async measure<T>(
    work: () => Promise<T>,
    signal?: AbortSignal,
  ): Promise<{
    value: T;
    settlement: GuestTurnSettlement;
  }> {
    const controller = new AbortController();
    const scope: Measurement = {
      calls: [],
      controller,
      active: true,
      signal: signal
        ? AbortSignal.any([signal, controller.signal])
        : controller.signal,
    };
    try {
      scope.signal.throwIfAborted();
      const value = await this.storage.run(scope, work);
      scope.signal.throwIfAborted();
      const settlement = scope.calls.reduce<GuestTurnSettlement>(
        (total, call) =>
          sumGuestSettlements(
            total,
            guestTurnSettlement(
              [{ usage: call.usage }],
              openAiGuestPricing(call.model),
            ),
          ),
        nothingCalled,
      );
      return { value, settlement };
    } finally {
      scope.active = false;
      controller.abort();
    }
  }
}
