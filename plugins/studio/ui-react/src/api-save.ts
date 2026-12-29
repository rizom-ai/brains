import { z } from "@brains/utils/zod";
import { ApiError } from "./api-errors";
import { jsonWrite, type StudioRequests } from "./api-request";

const receipt = z.object({
  entityId: z.string().min(1),
  jobId: z.string(),
  skipped: z.boolean().optional(),
});
const confirmation = receipt.extend({
  token: z.uuid(),
  entityType: z.string(),
});

export function unconfirmed(error: unknown): boolean {
  return (
    !(error instanceof ApiError) || error.status >= 500 || error.status === 408
  );
}

/** Only the mounted editor opts in. Check the exact attempt once if its
 * response went missing. Never infer a receipt from matching content. */
export async function editorWrite(
  requests: StudioRequests,
  owner: string,
  input: { entityType: string; id?: string },
): Promise<{ entityId: string; jobId: string; skipped: boolean }> {
  const token = crypto.randomUUID();
  const headers = { "X-Studio-Principal": owner, "X-Studio-Save": token };
  const init = jsonWrite(input, {
    method: input.id === undefined ? "POST" : "PUT",
  });
  const writeHeaders = new Headers(init.headers);
  for (const [name, value] of Object.entries(headers))
    writeHeaders.set(name, value);
  const result = (
    data: z.output<typeof receipt>,
  ): { entityId: string; jobId: string; skipped: boolean } => {
    if (input.id !== undefined && data.entityId !== input.id)
      throw new Error("Unexpected save response");
    return {
      entityId: data.entityId,
      jobId: data.jobId,
      skipped: data.skipped ?? false,
    };
  };
  try {
    const reply = await requests.requestJson<unknown>(
      requests.path("entities"),
      { ...init, headers: writeHeaders },
    );
    return result(receipt.parse(reply));
  } catch (error) {
    if (!unconfirmed(error)) throw error;
    const answer = await requests
      .requestJson<unknown>(requests.path("entities?receipt=1"), {
        headers,
        cache: "no-store",
      })
      .catch(() => null);
    const checked = confirmation.safeParse(answer);
    if (
      checked.success &&
      checked.data.token === token &&
      checked.data.entityType === input.entityType
    )
      return result(checked.data);
    throw new Error("Save not confirmed", { cause: error });
  }
}
