import { z } from "@brains/utils/zod";
import { getTypeCapabilities } from "./editor-access";
import type { StudioRequestAccess } from "./editor-contracts";
import { jsonResponse } from "./editor-response";
import { readWorkEntity } from "./group-notes";
import type { StudioContext } from "./studio-context";

interface Receipt {
  entityType: string;
  entityId: string;
  jobId: string;
  skipped?: boolean;
}
export type ConfirmSave = (receipt: Receipt) => void;

/** One short-lived acknowledgement per editor submission. No text, no request
 * bodies, no write replay. A restart, eviction or a still-pending save means
 * unknown, never proof that the write failed. Scoped to one Studio instance. */
export class SaveReceipts {
  private readonly recent = new Map<
    string,
    { until: number; result?: Receipt }
  >();

  async write(
    request: Request,
    access: StudioRequestAccess,
    perform: (confirm?: ConfirmSave) => Promise<Response>,
  ): Promise<Response> {
    const token = request.headers.get("X-Studio-Save");
    if (token === null) return perform();
    const owner = access.principal.userId;
    if (
      request.headers.get("X-Studio-Principal") !== owner ||
      !z.uuid().safeParse(token).success
    )
      return jsonResponse({ error: "Account changed. Reopen the entry." }, 403);
    const key = `${owner}:${token}`;
    if (this.recent.has(key))
      return jsonResponse(
        { error: "Check the previous save before trying again." },
        409,
      );
    const now = Date.now();
    for (const [old, item] of this.recent) {
      if (item.until > now && this.recent.size < 256) break;
      this.recent.delete(old);
    }
    const slot: { until: number; result?: Receipt } = { until: now + 60_000 };
    this.recent.set(key, slot);
    return perform((result) => {
      slot.result = result;
    });
  }

  async read(
    context: StudioContext,
    request: Request,
    access: StudioRequestAccess,
  ): Promise<Response> {
    const owner = access.principal.userId;
    const token = request.headers.get("X-Studio-Save");
    const slot = this.recent.get(`${owner}:${token}`);
    const result = slot?.result;
    if (
      request.headers.get("X-Studio-Principal") !== owner ||
      !slot ||
      !result ||
      slot.until <= Date.now() ||
      !(await getTypeCapabilities(context, result.entityType, access)) ||
      !(await readWorkEntity(context, access, {
        entityType: result.entityType,
        id: result.entityId,
      }))
    )
      return jsonResponse({ error: "Save not confirmed" }, 404);
    return jsonResponse({ ...result, token });
  }
}
