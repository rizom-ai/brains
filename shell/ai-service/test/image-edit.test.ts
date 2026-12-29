import { describe, expect, it } from "bun:test";
import { createSilentLogger } from "@brains/test-utils";
import {
  ImageEditUnavailableError,
  canEditImages,
  editImageResult,
} from "../src/image-edit";
import {
  createProviderClients,
  type ProviderClients,
} from "../src/provider-clients";

const PNG_BASE64 = "iVBORw0KGgo=";
const PNG = Uint8Array.from(Buffer.from(PNG_BASE64, "base64"));

interface SentEdit {
  url: string;
  fields: Record<string, string>;
  image: { type: string; size: number; name: string } | undefined;
}

/** OpenAI's images API, answering every edit with one PNG and its usage. */
function openai(usage?: Record<string, unknown>): {
  clients: ProviderClients;
  sent: SentEdit[];
} {
  const sent: SentEdit[] = [];
  const respond = async (
    input: Parameters<typeof fetch>[0],
    init?: RequestInit,
  ): Promise<Response> => {
    const form = init?.body instanceof FormData ? init.body : new FormData();
    const fields: Record<string, string> = {};
    let image: SentEdit["image"];
    form.forEach((value, key) => {
      if (typeof value === "string") fields[key] = value;
      else image = { type: value.type, size: value.size, name: value.name };
    });
    sent.push({ url: String(input), fields, image });
    return Response.json({
      created: 0,
      data: [{ b64_json: PNG_BASE64 }],
      ...(usage && { usage }),
    });
  };
  const fetchImpl: typeof fetch = Object.assign(respond, {
    preconnect: globalThis.fetch.preconnect,
  });
  return {
    clients: createProviderClients({
      providerKeys: { openai: "sk-test" },
      fetch: fetchImpl,
    }),
    sent,
  };
}

describe("editing an image", () => {
  it("sends the picture and the prompt to OpenAI's edits endpoint", async () => {
    const { clients, sent } = openai();

    const result = await editImageResult(
      { bytes: PNG, mediaType: "image/png" },
      "Redraw this exact piece as a print",
      "gpt-image-2",
      {},
      clients,
      createSilentLogger(),
    );

    expect(result.base64).toBe(PNG_BASE64);
    expect(result.dataUrl).toBe(`data:image/png;base64,${PNG_BASE64}`);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.url).toBe("https://api.openai.com/v1/images/edits");
    expect(sent[0]?.fields).toMatchObject({
      model: "gpt-image-2",
      prompt: "Redraw this exact piece as a print",
      size: "1024x1024",
      quality: "medium",
    });
    // OpenAI refuses a file part without a name, which Bun sends for a Blob.
    expect(sent[0]?.image).toEqual({
      type: "image/png",
      size: PNG.length,
      name: "image.png",
    });
  });

  it("measures the cost from the reported usage, the input picture at the image input rate", async () => {
    const { clients } = openai({
      input_tokens: 1_100,
      output_tokens: 1_756,
      input_tokens_details: { text_tokens: 100, image_tokens: 1_000 },
    });

    const result = await editImageResult(
      { bytes: PNG, mediaType: "image/png" },
      "Redraw",
      "gpt-image-2",
      {},
      clients,
      createSilentLogger(),
    );

    // 100 × $5 + 1,000 × $8 + 1,756 × $30, per 1M tokens.
    expect(result.costMicroUsd).toBe(61_180);
  });

  it("leaves the cost unknown when the usage is not reported", async () => {
    const { clients } = openai();

    const result = await editImageResult(
      { bytes: PNG, mediaType: "image/png" },
      "Redraw",
      "gpt-image-2",
      {},
      clients,
      createSilentLogger(),
    );

    expect(result.costMicroUsd).toBeUndefined();
  });

  it("is unavailable for a model that cannot edit, and says so before calling anything", async () => {
    const { clients, sent } = openai();

    expect(canEditImages(clients, "gpt-image-2")).toBe(true);
    expect(canEditImages(clients, undefined)).toBe(true);
    expect(canEditImages(clients, "google:gemini-3-pro-image-preview")).toBe(
      false,
    );
    expect(canEditImages(clients, "local:z-image-turbo")).toBe(false);
    expect(canEditImages(clients, "dall-e-3")).toBe(false);

    const editing = editImageResult(
      { bytes: PNG, mediaType: "image/png" },
      "Redraw",
      "local:z-image-turbo",
      {},
      clients,
      createSilentLogger(),
    );
    await expect(editing).rejects.toBeInstanceOf(ImageEditUnavailableError);
    await editing.catch(() => undefined);
    expect(sent).toHaveLength(0);
  });

  it("is unavailable without the provider's key", () => {
    const clients = createProviderClients({});

    expect(canEditImages(clients, "gpt-image-2")).toBe(false);
  });
});
