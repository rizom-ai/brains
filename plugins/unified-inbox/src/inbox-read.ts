import { defineRead } from "@brains/sdk/services";
import { inboxReadInputSchema, inboxReadSchema } from "./schemas";

/**
 * The Inbox as the agent reads it, as the tool `unified-inbox_list`: what
 * needs the owner across the brain's sources, with each item's ids and the
 * actions its source offers. Never an item's original text.
 */
export const inboxRead: ReturnType<
  typeof defineRead<"list", typeof inboxReadInputSchema, typeof inboxReadSchema>
> = defineRead({
  name: "list",
  description:
    "Read the Inbox: what needs the brain's owner across its sources, such as email, contact requests and questions to answer. Answers the open and high-urgency counts per source and a page of items, high urgency first and then newest, each with its sourceId, itemId and the actions its source offers. Narrow by sourceId, urgency or a source's facets; page with offset and limit. Act on items with unified-inbox_act.",
  permission: "admin",
  input: inboxReadInputSchema,
  output: inboxReadSchema,
});
