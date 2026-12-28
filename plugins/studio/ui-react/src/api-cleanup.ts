import {
  cleanupPageSchema,
  cleanupResultSchema,
  cleanupRetryPreviewSchema,
  cleanupUsesSchema,
  type CleanupUses,
  type CleanupPage,
  type CleanupResult,
} from "../../src/cleanup-contract";
import { z } from "@brains/utils/zod";
import type { StudioRequests } from "./api-request";

/** Older copies of files and failed attempts: what uses them, and removing, replacing or retrying them. */
export class StudioCleanupApi {
  private readonly requests: StudioRequests;

  constructor(requests: StudioRequests) {
    this.requests = requests;
  }

  async cleanupPage(offset: number, signal: AbortSignal): Promise<CleanupPage> {
    return cleanupPageSchema.parse(
      await this.requests.requestJson<unknown>(
        this.requests.path(`cleanup?offset=${offset}`),
        {
          signal,
          cache: "no-store",
        },
      ),
    );
  }

  async moreCleanupUses(
    ticket: string,
    signal: AbortSignal,
  ): Promise<CleanupUses> {
    return cleanupUsesSchema.parse(
      await this.requests.sendJson<unknown>(
        this.requests.path("cleanup"),
        { action: "more-uses", ticket },
        { signal },
      ),
    );
  }

  async reviewCleanupRetry(
    ticket: string,
  ): Promise<{ summary: string; preview: string }> {
    return cleanupRetryPreviewSchema.parse(
      await this.requests.sendJson<unknown>(this.requests.path("cleanup"), {
        action: "review-retry",
        ticket,
      }),
    );
  }

  async retryCleanup(ticket: string): Promise<void> {
    z.object({ status: z.literal("queued") }).parse(
      await this.requests.sendJson<unknown>(this.requests.path("cleanup"), {
        action: "retry",
        ticket,
        confirmed: true,
      }),
    );
  }

  async replaceCleanupAttachment(ticket: string): Promise<void> {
    z.strictObject({ status: z.literal("updated") }).parse(
      await this.requests.sendJson<unknown>(this.requests.path("cleanup"), {
        action: "replace-attachment",
        ticket,
        confirmed: true,
      }),
    );
  }

  async removeCleanup(tickets: string[]): Promise<CleanupResult> {
    return cleanupResultSchema.parse(
      await this.requests.sendJson<unknown>(this.requests.path("cleanup"), {
        action: "remove",
        tickets,
        confirmed: true,
      }),
    );
  }
}
