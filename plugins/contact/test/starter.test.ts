import { describe, expect, it, spyOn } from "bun:test";
import { entityStartersContract } from "@brains/contracts";
import { formDefinitionSchema, formFields } from "@brains/forms";
import { baseEntitySchema, createServicePluginContext } from "@brains/plugins";
import {
  createMockShell,
  createTestEntityAdapter,
  registerAll,
} from "@brains/plugins/test";
import { CONTACT_STARTER, contactRequestTarget } from "../src";
import { createContactPlugins } from "./contact-plugins";

/** The form a new contact form starts from, as Studio files it: under its
 * title. */
const started = formDefinitionSchema.parse({
  ...CONTACT_STARTER.definition,
  id: "get-in-touch",
});

describe("the contact starter for a new form", () => {
  it("asks for a name, an email and a message, at the path its title gives, and contact requests hold it", () => {
    expect(started).toMatchObject({
      target: "contact-request",
      path: "/get-in-touch",
      title: "Get in touch",
    });
    expect(
      formFields(started).map(({ id, kind, required }) => [id, kind, required]),
    ).toEqual([
      ["name", "text", true],
      ["email", "email", true],
      ["message", "longText", false],
    ]);
    expect(contactRequestTarget.refuse(started)).toBeUndefined();
  });

  it("is what the contact package offers Studio for a new form, and only for a form", async () => {
    const shell = createMockShell({ domain: "brain.test" });
    spyOn(shell, "getPluginWebRoutes").mockReturnValue([]);
    shell
      .getEntityRegistry()
      .registerEntityType(
        "form",
        baseEntitySchema.partial().passthrough(),
        createTestEntityAdapter("form"),
      );
    await registerAll(shell, createContactPlugins());
    const studio = createServicePluginContext(shell, "studio");
    expect(
      await studio.messaging.gather(entityStartersContract, {
        entityType: "form",
      }),
    ).toMatchObject({
      status: "answered",
      answers: [
        [
          {
            id: "contact",
            label: "Contact form — messages to you",
            fields: { target: "contact-request", title: "Get in touch" },
          },
        ],
      ],
    });
    expect(
      await studio.messaging.gather(entityStartersContract, {
        entityType: "note",
      }),
    ).toMatchObject({ status: "answered", answers: [[]] });
  });
});
