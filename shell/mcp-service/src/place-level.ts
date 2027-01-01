import { PermissionService, type UserPermissionLevel } from "@brains/templates";
import { z } from "@brains/utils/zod";
import type {
  Tool,
  ToolContext,
  ToolResponse,
  ToolSuccessResponse,
} from "./types";

/**
 * In a shared place, such as a channel, a call carries two levels:
 * `userPermissionLevel`, what everyone who reads the answer may see, and
 * `actorPermissionLevel`, what the asker themselves may do. Reading and
 * showing go by the first. Only leave to act goes by the second, through
 * here, so a tool that knows nothing of places refuses rather than leaks.
 */

/** What an action above the place answers instead of what it would show. */
export const PRIVATE_ELSEWHERE_ERROR =
  "Nothing was done: this needs an approval or details that not everyone in this conversation may see. Offer to do it privately instead.";

const PRIVATE_FAILURE_ERROR =
  "It did not work. The reason is not shown here, because not everyone in this conversation may see it. Offer to look at it privately instead.";

const PRIVATE_DONE_MESSAGE =
  "It ran. What it returned is not shown here, because not everyone in this conversation may see it.";

/** An action answers also when its item was skipped or failed: none was done. */
const nothingDoneSchema = z.object({ done: z.literal(0) });

/** What the place learns of something that answered: whether it worked. */
function toldToPlace({ data }: ToolSuccessResponse): ToolResponse {
  return nothingDoneSchema.safeParse(data).success
    ? { success: false, error: PRIVATE_FAILURE_ERROR }
    : { success: true, message: PRIVATE_DONE_MESSAGE, data: {} };
}

/** The level an action is authorized at: the asker's own. */
export function actingPermissionLevel(
  context: Pick<ToolContext, "userPermissionLevel" | "actorPermissionLevel">,
): UserPermissionLevel {
  return (
    context.actorPermissionLevel ?? context.userPermissionLevel ?? "public"
  );
}

/**
 * Run something that needs `required`. When the asker has it and the place
 * does not, it runs as the asker and the place learns only whether it worked;
 * what it would put up for approval is refused, since an approval shows it.
 * It runs without the place's address, so nothing it starts reports there.
 */
export async function runAtPlaceLevel(
  required: UserPermissionLevel,
  context: ToolContext,
  run: (context: ToolContext) => Promise<ToolResponse>,
): Promise<ToolResponse> {
  const acting = actingPermissionLevel(context);
  if (
    PermissionService.hasPermission(
      context.userPermissionLevel ?? "public",
      required,
    ) ||
    !PermissionService.hasPermission(acting, required)
  ) {
    return run(context);
  }
  const {
    conversationId: _conversationId,
    channelId: _channelId,
    channelName: _channelName,
    progressToken: _progressToken,
    sendProgress: _sendProgress,
    actorPermissionLevel: _actorPermissionLevel,
    onlyAskerReads: _onlyAskerReads,
    noteGroupRecords: _noteGroupRecords,
    readers: _readers,
    ...elsewhere
  } = context;
  try {
    const result = await run({ ...elsewhere, userPermissionLevel: acting });
    if ("needsConfirmation" in result)
      return { success: false, error: PRIVATE_ELSEWHERE_ERROR };
    return result.success
      ? toldToPlace(result)
      : { success: false, error: PRIVATE_FAILURE_ERROR };
  } catch (error) {
    // A stopped turn stops here too, and says nothing of what it was doing.
    if (context.signal?.aborted) throw error;
    // What went wrong may name what the place may not see, so the place hears
    // that it failed and the asker can find out why in private.
    return { success: false, error: PRIVATE_FAILURE_ERROR };
  }
}

/** Call a tool for a turn: one that keeps to the place itself, as it is. */
export function runToolAtPlaceLevel(
  tool: Pick<Tool, "handler" | "keepsToPlace" | "visibility">,
  input: unknown,
  context: ToolContext,
): Promise<ToolResponse> {
  return tool.keepsToPlace
    ? tool.handler(input, context)
    : runAtPlaceLevel(tool.visibility ?? "admin", context, (given) =>
        tool.handler(input, given),
      );
}
