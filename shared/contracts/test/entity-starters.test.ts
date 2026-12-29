import { describe, expect, it } from "bun:test";
import {
  entityStarterSchema,
  entityStartersContract,
  entityStartersRequestSchema,
  entityStartersResponseSchema,
} from "../src/entity-starters";

// A new entry can start from a starter: any installed package offers some
// for a type, its own or another's, and Studio asks every package for the
// type it creates.
describe("entity starters", () => {
  const contactForm = {
    id: "contact",
    label: "Contact form",
    description: "Messages to you, with a name and an email to reply to.",
    fields: { title: "Get in touch", target: "contact-request" },
  };

  it("collects the starters every package offers for one type", () => {
    expect(entityStartersContract.name).toBe("entities:starters");
    expect(entityStartersContract.delivery).toBe("collect");
    expect(entityStartersRequestSchema.parse({ entityType: "form" })).toEqual({
      entityType: "form",
    });
    expect(() => entityStartersRequestSchema.parse({})).toThrow();
  });

  it("answers with a starter's id, label, description and starting fields, or none", () => {
    expect(entityStartersResponseSchema.parse([contactForm])).toEqual([
      contactForm,
    ]);
    expect(entityStartersResponseSchema.parse([])).toEqual([]);
    expect(
      entityStarterSchema.parse({ ...contactForm, body: "Write to us." }),
    ).toMatchObject({ body: "Write to us." });
  });

  it("refuses a starter without a slug id, a label or a description", () => {
    expect(() =>
      entityStarterSchema.parse({ ...contactForm, id: "Contact form" }),
    ).toThrow();
    expect(() =>
      entityStarterSchema.parse({ ...contactForm, label: "" }),
    ).toThrow();
    expect(() =>
      entityStarterSchema.parse({ ...contactForm, description: " " }),
    ).toThrow();
  });

  it("holds starting fields only as JSON", () => {
    expect(() =>
      entityStarterSchema.parse({
        ...contactForm,
        fields: { when: new Date(0) },
      }),
    ).toThrow();
  });
});
