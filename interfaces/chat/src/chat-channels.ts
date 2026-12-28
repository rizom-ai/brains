import { MATRIX_USER_ID_PATTERN } from "@brains/contracts";
import {
  interfaceRuntime,
  withChannels,
} from "@brains/sdk/internal/interface-runtime";
import type { ChatFetch } from "./chat-input-builder";
import type { ChatInterfaceDefinition } from "./chat-state";
import { matrixDelivery } from "./matrix-homeserver";
import { ownerMatrixDelivery } from "./owner-chat";

/** One channel per configured platform, in the worker too. */
export function withPlatformChannels(
  chat: ChatInterfaceDefinition,
  fetchFn: ChatFetch | undefined,
): ChatInterfaceDefinition {
  return withChannels(chat, (context) => {
    const { config } = context;
    return [
      ...(config.adapters.discord || config.ownerDiscord
        ? [
            {
              descriptor: {
                type: "discord",
                displayName: "Discord",
                subjectLabel: "Discord user ID",
                subjectPattern: { source: "^[0-9]{17,20}$" },
                manualDelivery: true,
              },
            },
          ]
        : []),
      ...(config.adapters.slack || config.ownerSlack
        ? [
            {
              descriptor: {
                type: "slack",
                displayName: "Slack",
                subjectLabel: "Slack member ID",
                subjectPattern: { source: "^[UW][A-Z0-9]+$" },
                manualDelivery: true,
              },
            },
          ]
        : []),
      ...(config.adapters.matrix || config.ownerMatrix
        ? [
            {
              descriptor: {
                type: "matrix",
                displayName: "Matrix",
                subjectLabel: "Matrix user ID",
                subjectPattern: { source: MATRIX_USER_ID_PATTERN.source },
              },
              // Straight to the homeserver: the worker delivers too, and no
              // Matrix sync runs there.
              delivery: config.adapters.matrix
                ? matrixDelivery(
                    config.adapters.matrix,
                    fetchFn,
                    interfaceRuntime(context),
                  )
                : ownerMatrixDelivery(
                    interfaceRuntime(context),
                    config,
                    fetchFn ?? fetch,
                  ),
            },
          ]
        : []),
    ];
  });
}
