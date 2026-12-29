import { describe, expect, it } from "bun:test";
import {
  createShellConfig,
  getStandardConfig,
  logLevelSchema,
  reasoningEffortSchema,
  shellConfigSchema,
} from "../src/config";
import { createAIModelConfig } from "../src/initialization/service-config";
import { getErrorMessage, InvalidSettingsError } from "@brains/utils/error";

describe("shell config schema", () => {
  it("exposes the log level and reasoning effort enums it validates with", () => {
    expect(shellConfigSchema.shape.logging.unwrap().shape.level.unwrap()).toBe(
      logLevelSchema,
    );
    expect(shellConfigSchema.shape.ai.shape.reasoningEffort.unwrap()).toBe(
      reasoningEffortSchema,
    );
  });
});

describe("a shell config with settings that do not validate", () => {
  const messageOf = (
    input: Parameters<typeof createShellConfig>[0],
  ): string => {
    try {
      createShellConfig(input);
    } catch (error) {
      expect(error).toBeInstanceOf(InvalidSettingsError);
      return getErrorMessage(error);
    }
    throw new Error("The config was accepted");
  };

  it("names each setting as it was written, on a line of its own", () => {
    expect(
      messageOf({
        ai: { model: "local:qwen3:4b", temperature: 3 },
        encryptionKey: "too-short",
        jobQueue: { workerConcurrency: 99 },
      }).split("\n"),
    ).toEqual([
      "Invalid settings:",
      "  - jobQueue.workerConcurrency: Too big: expected number to be <=32",
      "  - temperature: Too big: expected number to be <=2",
      "  - modelRuntime.url: required by local:qwen3:4b",
      "  - BRAIN_ENCRYPTION_KEY (environment variable): Too small: expected string to have >=32 characters",
    ]);
  });

  it("says a model's provider is not supported, and which are", () => {
    for (const [model, provider] of [
      ["groq:llama-3.1-70b", "groq"],
      // A known local model family, but written as a provider prefix.
      ["mistral:large", "mistral"],
    ]) {
      const message = messageOf({ ai: { model: model ?? "" } });
      expect(message).toContain(
        `  - model: "${provider}" is not a supported provider`,
      );
      expect(message).toContain("anthropic, openai, google, local");
      expect(message).toContain(`local:${model}`);
      expect(message).not.toContain("modelRuntime.url:");
    }
  });

  it("still takes a runtime's bare model tag once the runtime is set", () => {
    expect(
      createShellConfig({
        ai: { model: "mistral:7b", modelRuntimeUrl: "http://models:11434" },
      }).ai.model,
    ).toBe("mistral:7b");
  });
});

describe("shell config", () => {
  it("preserves shared conversation spaces", () => {
    const config = createShellConfig({
      ai: { providerKeys: { openai: "test-key" }, model: "gpt-4o-mini" },
      spaces: ["discord:project-*"],
    });

    expect(config.spaces).toEqual(["discord:project-*"]);
  });

  it("keeps a site's entity display whole, its menu label included", () => {
    const paperstage = {
      label: "Paperstage",
      pluralName: "paperstages",
      detailTemplate: "paperstage:paperstage-detail",
      citable: true,
      navigation: {
        show: true,
        label: "Gallery",
        slot: "primary" as const,
        priority: 20,
      },
    };
    const config = createShellConfig({
      ai: { providerKeys: { openai: "test-key" }, model: "gpt-4o-mini" },
      entityDisplay: { paperstage },
    });

    expect(config.entityDisplay?.["paperstage"]).toEqual(paperstage);
  });

  it("preserves configured reasoning effort", () => {
    const config = createShellConfig({
      ai: {
        providerKeys: { openai: "test-key" },
        model: "gpt-5.6-luna",
        reasoningEffort: "low",
      },
    });

    expect(config.ai.reasoningEffort).toBe("low");
  });

  it("uses bounded parallel job execution by default and accepts an override", () => {
    expect(
      createShellConfig({
        ai: { providerKeys: { openai: "test-key" }, model: "gpt-4o-mini" },
      }).jobQueue.workerConcurrency,
    ).toBe(4);
    expect(
      createShellConfig({
        ai: { providerKeys: { openai: "test-key" }, model: "gpt-4o-mini" },
        jobQueue: { workerConcurrency: 2 },
      }).jobQueue.workerConcurrency,
    ).toBe(2);
  });

  it("fills every default from the schema", () => {
    const config = createShellConfig({
      ai: { providerKeys: { openai: "test-key" }, model: "gpt-4o-mini" },
    });

    expect(config.name).toBe("brain-app");
    expect(config.version).toBe("1.0.0");
    expect(config.dataDir).toBe("./brain-data");
    expect(config.themeCSS).toBe("");
    expect(config.preferLocalUrls).toBe(false);
    expect(config.production).toBe(false);
    expect(config.features).toEqual({});
    expect(config.spaces).toEqual([]);
    expect(config.plugins).toEqual([]);
    expect(config.permissions).toEqual({});
    expect(config.logging).toEqual({
      level: "info",
      format: "text",
      context: "shell",
    });
    expect(config.ai).toEqual({
      providerKeys: { openai: "test-key" },
      model: "gpt-4o-mini",
      embeddingModel: "openai:text-embedding-3-small",
      temperature: 0.7,
      webSearch: true,
    });
    expect(config.embedding).toEqual({ enabled: true });
  });

  it("keeps a configured embedding model", () => {
    const config = createShellConfig({
      ai: {
        providerKeys: { openai: "test-key" },
        model: "gpt-4o-mini",
        embeddingModel: "openai:text-embedding-3-large",
      },
    });

    expect(config.ai.embeddingModel).toBe("openai:text-embedding-3-large");
  });

  it("rejects an embedding model without a profile", () => {
    expect(() =>
      createShellConfig({
        ai: {
          providerKeys: { openai: "test-key" },
          model: "gpt-4o-mini",
          embeddingModel: "openai:text-embedding-ada-002",
        },
      }),
    ).toThrow(/Unsupported embedding model .*openai:text-embedding-ada-002/);
  });

  it("serves a local embedding model from the model runtime", () => {
    const config = createShellConfig({
      ai: {
        providerKeys: { openai: "test-key" },
        model: "gpt-4o-mini",
        embeddingModel: "local:embeddinggemma-2:270m",
        modelRuntimeUrl: "http://models:11434",
      },
    });

    expect(config.ai.modelRuntimeUrl).toBe("http://models:11434");
  });

  it("rejects a local embedding model without the model runtime's URL", () => {
    expect(() =>
      createShellConfig({
        ai: {
          providerKeys: { openai: "test-key" },
          model: "gpt-4o-mini",
          embeddingModel: "local:embeddinggemma-2:270m",
        },
      }),
    ).toThrow(/modelRuntime\.url: required by local:embeddinggemma-2:270m/);
  });

  it("rejects a local text model without the model runtime's URL", () => {
    expect(() =>
      createShellConfig({
        ai: { providerKeys: { openai: "test-key" }, model: "local:qwen3:4b" },
      }),
    ).toThrow(/modelRuntime\.url: required by local:qwen3:4b/);
    expect(
      createShellConfig({
        ai: {
          providerKeys: { openai: "test-key" },
          model: "local:qwen3:4b",
          modelRuntimeUrl: "http://models:11434",
        },
      }).ai.model,
    ).toBe("local:qwen3:4b");
  });

  it("takes a local answer model from the model runtime", () => {
    expect(
      createShellConfig({
        ai: {
          providerKeys: { openai: "test-key" },
          model: "local:qwen3:30b-a3b",
          answerModel: "local:qwen3:30b-a3b-instruct-2507-q4_K_M",
          modelRuntimeUrl: "http://models:11434",
        },
      }).ai.answerModel,
    ).toBe("local:qwen3:30b-a3b-instruct-2507-q4_K_M");
  });

  it("rejects an answer model that is not local", () => {
    expect(() =>
      createShellConfig({
        ai: {
          providerKeys: { openai: "test-key" },
          model: "gpt-6-luna",
          answerModel: "openai:gpt-5.4-mini",
        },
      }),
    ).toThrow(/answerModel must be a local: model/);
  });

  it("rejects a local answer model without the model runtime's URL", () => {
    expect(() =>
      createShellConfig({
        ai: {
          providerKeys: { openai: "test-key" },
          model: "gpt-6-luna",
          answerModel: "local:qwen3:30b-a3b-instruct-2507-q4_K_M",
        },
      }),
    ).toThrow(
      /modelRuntime\.url: required by local:qwen3:30b-a3b-instruct-2507-q4_K_M/,
    );
  });

  it("takes a local vision model", () => {
    expect(
      createShellConfig({
        ai: {
          model: "local:qwen3:30b-a3b",
          visionModel: "local:qwen3-vl:8b",
          embeddingModel: "local:embeddinggemma-2:270m",
          modelRuntimeUrl: "http://models:11434",
        },
      }).ai.visionModel,
    ).toBe("local:qwen3-vl:8b");
  });

  it("rejects a vision model that is not local", () => {
    expect(() =>
      createShellConfig({
        ai: {
          providerKeys: { openai: "test-key" },
          model: "gpt-6-luna",
          visionModel: "openai:gpt-5.4-mini",
        },
      }),
    ).toThrow(/visionModel must be a local: model/);
  });

  it("rejects a local vision model without the model runtime's URL", () => {
    expect(() =>
      createShellConfig({
        ai: {
          providerKeys: { openai: "test-key" },
          model: "gpt-6-luna",
          visionModel: "local:qwen3-vl:8b",
        },
      }),
    ).toThrow(/modelRuntime\.url: required by local:qwen3-vl:8b/);
  });

  it("takes an image model and hands it to the AI service", () => {
    const config = createShellConfig({
      ai: {
        model: "local:qwen3:30b-a3b",
        imageModel: "local:z-image-turbo",
        embeddingModel: "local:embeddinggemma-2:270m",
        modelRuntimeUrl: "http://models:11434",
      },
    });

    expect(createAIModelConfig(config).imageModel).toBe("local:z-image-turbo");
  });

  it("rejects a local image model without the model runtime's URL", () => {
    expect(() =>
      createShellConfig({
        ai: {
          providerKeys: { openai: "test-key" },
          model: "gpt-6-luna",
          imageModel: "local:z-image-turbo",
        },
      }),
    ).toThrow(/modelRuntime\.url: required by local:z-image-turbo/);
  });

  it("rejects a text model of an unknown provider", () => {
    expect(() =>
      createShellConfig({
        ai: {
          providerKeys: { openai: "test-key" },
          model: "groq:llama-3.1-70b",
        },
      }),
    ).toThrow(/model: "groq" is not a supported provider/);
  });

  it("uses the standard database paths unless a database is overridden", () => {
    const standard = getStandardConfig();
    const config = createShellConfig({
      ai: { providerKeys: { openai: "test-key" }, model: "gpt-4o-mini" },
      conversationDatabase: { url: "file:elsewhere.db" },
    });

    expect(config.database).toEqual(standard.database);
    expect(config.jobQueueDatabase).toEqual(standard.jobQueueDatabase);
    expect(config.runtimeStateDatabase).toEqual(standard.runtimeStateDatabase);
    expect(config.embeddingDatabase).toEqual(standard.embeddingDatabase);
    expect(config.conversationDatabase).toEqual({ url: "file:elsewhere.db" });
  });

  it("defaults to no provider keys when only a model is configured", () => {
    const config = createShellConfig({ ai: { model: "gpt-4o-mini" } });

    expect(config.ai.providerKeys).toEqual({});
  });

  it("rejects a configuration without a model", () => {
    expect(() =>
      createShellConfig({ ai: { providerKeys: { openai: "test-key" } } }),
    ).toThrow();
  });

  it("omits optional fields that were not provided", () => {
    const config = createShellConfig({
      ai: { providerKeys: { openai: "test-key" }, model: "gpt-4o-mini" },
    });

    const absent = [
      "siteBaseUrl",
      "localSiteUrl",
      "gitBrokerSocket",
      "gitBrokerCheckout",
      "entityDisplay",
      "profileKind",
      "identity",
      "profile",
      "agentInstructions",
      "evalHandlerRegistry",
    ];
    expect(Object.keys(config).filter((key) => absent.includes(key))).toEqual(
      [],
    );
    expect(Object.keys(config.ai)).not.toContain("imageModel");
    expect(Object.keys(config.ai)).not.toContain("reasoningEffort");
    expect(Object.keys(config.logging)).not.toContain("file");
  });

  it("keeps optional fields that were provided", () => {
    const config = createShellConfig({
      ai: {
        providerKeys: { openai: "test-key" },
        model: "gpt-4o-mini",
        imageModel: "gemini-3-pro-image-preview",
      },
      logging: { level: "debug", file: "/var/log/brain.log" },
      siteBaseUrl: "https://example.test",
      localSiteUrl: "http://localhost:3000",
      gitBrokerSocket: "/tmp/broker.sock",
      gitBrokerCheckout: "/srv/checkout",
      dataDir: "/srv/data",
      profileKind: "person",
      entityDisplay: { note: { label: "Note" } },
    });

    expect(config.ai.imageModel).toBe("gemini-3-pro-image-preview");
    expect(config.logging).toEqual({
      level: "debug",
      format: "text",
      context: "shell",
      file: "/var/log/brain.log",
    });
    expect(config.siteBaseUrl).toBe("https://example.test");
    expect(config.localSiteUrl).toBe("http://localhost:3000");
    expect(config.gitBrokerSocket).toBe("/tmp/broker.sock");
    expect(config.gitBrokerCheckout).toBe("/srv/checkout");
    expect(config.dataDir).toBe("/srv/data");
    expect(config.profileKind).toBe("person");
    expect(config.entityDisplay).toEqual({ note: { label: "Note" } });
  });

  // The site's entity display reaches every reader whole from here: the site
  // builder, answer sources and entity links read this one map.
  it("keeps every entity display setting the site declares", () => {
    const entityDisplay = {
      post: {
        label: "Essay",
        citable: true,
        paginate: true,
        detailTemplate: "blog:essay",
        navigation: { slot: "primary" as const, priority: 10 },
      },
      topic: { label: "Topic", navigation: { slot: "secondary" as const } },
    };
    const config = createShellConfig({
      ai: { providerKeys: { openai: "test-key" }, model: "gpt-4o-mini" },
      entityDisplay,
    });

    expect(config.entityDisplay).toEqual(entityDisplay);
  });

  it("carries runtime objects through by reference", () => {
    const permissions = { rules: [] };
    const identity = {
      name: "Rover",
      role: "assistant",
      purpose: "help",
      values: ["care"],
    };
    const agentInstructions = ["be brief"];
    const config = createShellConfig({
      ai: { providerKeys: { openai: "test-key" }, model: "gpt-4o-mini" },
      permissions,
      identity,
      agentInstructions,
    });

    expect(config.permissions).toBe(permissions);
    expect(config.identity).toBe(identity);
    expect(config.agentInstructions).toBe(agentInstructions);
  });
});

describe("standard shell paths", () => {
  it("uses fixed relative defaults and ignores ambient env", () => {
    // Environment policy (XDG_DATA_HOME etc.) belongs to the app/deploy
    // layer, which passes explicit config in; core stays deterministic.
    process.env["XDG_DATA_HOME"] = "/somewhere-else";
    try {
      const config = getStandardConfig();

      expect(config.database.url).toBe("file:./data/brain.db");
      expect(config.jobQueueDatabase.url).toBe("file:./data/brain-jobs.db");
      expect(config.conversationDatabase.url).toBe(
        "file:./data/conversations.db",
      );
      expect(config.runtimeStateDatabase.url).toBe(
        "file:./data/runtime-state.db",
      );
      expect(config.embeddingDatabase.url).toBe("file:./data/embeddings.db");
      expect(config.embedding.enabled).toBe(true);
    } finally {
      delete process.env["XDG_DATA_HOME"];
    }
  });

  it("does not read database auth tokens from ambient env", () => {
    const config = getStandardConfig();

    expect(config.database.authToken).toBeUndefined();
    expect(config.embeddingDatabase.authToken).toBeUndefined();
    expect(config.jobQueueDatabase.authToken).toBeUndefined();
    expect(config.conversationDatabase.authToken).toBeUndefined();
    expect(config.runtimeStateDatabase.authToken).toBeUndefined();
  });
});
