import type { StudioFieldWidget } from "./config";
import type {
  EditorRouteOptions,
  StudioRequestAccess,
} from "./editor-contracts";
import { admittedGroupDescriptor } from "./editor-groupings";
import { configuredProjectGrouping } from "./project-binding";
import type { StudioContext } from "./studio-context";

/**
 * A project is bound to one value of the brain's project grouping, and no
 * other grouping is taken, so its form names that grouping and offers the
 * values the grouping allows.
 */
export async function projectFormFields(
  context: StudioContext,
  access: StudioRequestAccess,
  fields: StudioFieldWidget[],
  getDefinitions: EditorRouteOptions["getGroupingDefinitions"],
): Promise<StudioFieldWidget[]> {
  const key = await configuredProjectGrouping(context);
  const grouping =
    key === null
      ? undefined
      : await admittedGroupDescriptor(context, access, key, getDefinitions);
  if (!grouping) return fields;
  const values = grouping.rules?.values;
  return fields.map((field) => {
    if (field.name === "grouping")
      return {
        ...field,
        widget: "select",
        options: [grouping.key],
        default: grouping.key,
      };
    if (field.name === "value")
      return {
        ...field,
        description: `What its notes and tasks carry under ${grouping.label}. It cannot change later.`,
        ...(values && { widget: "select", options: [...values] }),
      };
    return field;
  });
}
