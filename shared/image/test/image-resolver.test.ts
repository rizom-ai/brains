import { createMockShell } from "@brains/plugins/test";
import { describe, expect, it } from "bun:test";
import {
  resolveImage,
  resolveEntityCoverImage,
  extractCoverImageId,
  setCoverImageId,
  extractOgImageId,
  setOgImageId,
} from "../src/lib/image-resolver";
import type { Image } from "../src/schemas/image";
import type { BaseEntity } from "@brains/entity-service";
import { BODY_OPENING_BLOCK_CASES } from "@brains/test-utils";

// Minimal 1x1 pixel PNG (base64)
const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const TINY_PNG_DATA_URL = `data:image/png;base64,${TINY_PNG_BASE64}`;

const mockImageEntity: Image = {
  id: "hero-image",
  entityType: "image",
  content: TINY_PNG_DATA_URL,
  visibility: "public",
  metadata: {
    title: "Hero Image",
    alt: "A hero image for the blog",
    format: "png",
    width: 1,
    height: 1,
  },
  created: new Date().toISOString(),
  updated: new Date().toISOString(),
  contentHash: "abc123",
};

describe("resolveImage", () => {
  function imageService(): ReturnType<
    ReturnType<typeof createMockShell>["getEntityService"]
  > {
    const shell = createMockShell();
    shell.addEntities([mockImageEntity]);
    return shell.getEntityService();
  }

  it("should resolve an existing image entity by ID", async () => {
    const result = await resolveImage("hero-image", imageService());

    expect(result).toBeDefined();
    expect(result?.url).toBe(TINY_PNG_DATA_URL);
    expect(result?.alt).toBe("A hero image for the blog");
    expect(result?.title).toBe("Hero Image");
    expect(result?.width).toBe(1);
    expect(result?.height).toBe(1);
  });

  it("renders an asset-backed image as a data URL built from its bytes", async () => {
    const shell = createMockShell();
    const service = shell.getEntityService();
    const asset = await service.stageAsset(
      Buffer.from(TINY_PNG_BASE64, "base64"),
    );
    shell.addEntities([
      {
        ...mockImageEntity,
        content: asset.ref,
        metadata: { ...mockImageEntity.metadata, mediaType: "image/png" },
      },
    ]);

    const result = await resolveImage("hero-image", service);

    expect(result?.url).toBe(TINY_PNG_DATA_URL);
  });

  it("resolves nothing for an image whose bytes do not exist yet", async () => {
    const shell = createMockShell();
    shell.addEntities([
      {
        ...mockImageEntity,
        content: "",
        metadata: { title: "Hero Image", alt: "Hero", status: "pending" },
      },
    ]);

    expect(
      await resolveImage("hero-image", shell.getEntityService()),
    ).toBeUndefined();
  });

  it("should return undefined for non-existent image", async () => {
    const result = await resolveImage("non-existent", imageService());

    expect(result).toBeUndefined();
  });

  it("renders nothing for a pending image, which has no bytes yet", async () => {
    const shell = createMockShell();
    shell.addEntities([
      {
        ...mockImageEntity,
        id: "pending-image",
        content: "",
        metadata: { title: "Pending", status: "pending" },
      },
    ]);

    expect(
      await resolveImage("pending-image", shell.getEntityService()),
    ).toBeUndefined();
  });
});

// Helper to create mock entity with frontmatter
function createMockEntity(content: string): BaseEntity {
  return {
    id: "test-entity-1",
    entityType: "test",
    content,
    visibility: "public",
    metadata: {},
    created: new Date().toISOString(),
    updated: new Date().toISOString(),
    contentHash: "def456",
  };
}

describe("extractCoverImageId", () => {
  it("should extract coverImageId from frontmatter", () => {
    const entity = createMockEntity(`---
coverImageId: hero-image
title: Test
---

# Test Content`);

    const result = extractCoverImageId(entity, "document");

    expect(result).toBe("hero-image");
  });

  it("should return undefined when no coverImageId in frontmatter", () => {
    const entity = createMockEntity(`---
title: Test
---

# Test Content`);

    const result = extractCoverImageId(entity, "document");

    expect(result).toBeUndefined();
  });

  it("should return undefined for content without frontmatter", () => {
    const entity = createMockEntity("# Just plain content");

    const result = extractCoverImageId(entity, "document");

    expect(result).toBeUndefined();
  });

  it("should handle invalid frontmatter gracefully", () => {
    const entity = createMockEntity("---\ninvalid yaml: [unclosed");

    const result = extractCoverImageId(entity, "document");

    expect(result).toBeUndefined();
  });
});

describe("frontmatter fences", () => {
  it.each([
    ["a bare fence", "\n", "---"],
    ["a fence with a trailing space", "\n", "--- "],
    ["a fence with a trailing tab", "\n", "---\t"],
    ["a CRLF file", "\r\n", "---"],
    ["a CRLF file with a trailing space", "\r\n", "--- "],
  ])("reads cover and OG image IDs behind %s", (_label, eol, fence) => {
    const entity = createMockEntity(
      [
        "---",
        "coverImageId: hero-image",
        "ogImageId: post-og-image",
        fence,
        "",
        "# Test",
      ].join(eol),
    );

    expect(extractCoverImageId(entity, "document")).toBe("hero-image");
    expect(extractOgImageId(entity, "document")).toBe("post-og-image");
  });
});
describe("extractOgImageId", () => {
  it("should extract ogImageId from frontmatter", () => {
    const entity = createMockEntity(`---
ogImageId: post-og-image
title: Test
---

# Test Content`);

    const result = extractOgImageId(entity, "document");

    expect(result).toBe("post-og-image");
  });

  it("should return undefined when no ogImageId is present", () => {
    const entity = createMockEntity(`---
title: Test
---

# Test Content`);

    expect(extractOgImageId(entity, "document")).toBeUndefined();
  });
});

describe("image fields read from a body", () => {
  it.each(BODY_OPENING_BLOCK_CASES)(
    "reads the fields, not %s, for cover and OG images",
    (_name, body) => {
      const entity = {
        ...createMockEntity(body),
        metadata: { coverImageId: "stated-cover", ogImageId: "stated-og" },
      };
      expect(extractCoverImageId(entity, "body")).toBe("stated-cover");
      expect(extractOgImageId(entity, "body")).toBe("stated-og");
    },
  );

  it("takes no image from a body that opens with a block naming one", () => {
    const entity = createMockEntity(
      "---\ncoverImageId: hero-image\nogImageId: post-og-image\n---\n\nAn example.",
    );
    expect(extractCoverImageId(entity, "body")).toBeUndefined();
    expect(extractOgImageId(entity, "body")).toBeUndefined();
  });

  it("resolves a body's cover image from its fields", async () => {
    const shell = createMockShell();
    shell.addEntities([mockImageEntity]);
    const entity = {
      ...createMockEntity("---\ncoverImageId: other\n---\n\nAn example."),
      metadata: { coverImageId: "hero-image" },
    };
    const result = await resolveEntityCoverImage(
      entity,
      shell.getEntityService(),
      "body",
    );
    expect(result?.url).toBe(TINY_PNG_DATA_URL);
  });
});

describe("image fields on a body-only read", () => {
  it.each([
    ["coverImageId", setCoverImageId],
    ["ogImageId", setOgImageId],
  ] as const)(
    "sets and clears %s without rewriting the body's example",
    (key, setId) => {
      const body = `---\ntitle: Example\n${key}: illustration\n---\n\nInstructions`;
      const entity = createMockEntity(body);
      const set = setId(entity, "actual-image", "body");
      expect(set.content).toBe(body);
      expect(set.metadata[key]).toBe("actual-image");
      expect(entity.metadata).not.toHaveProperty(key);
      const cleared = setId(set, null, "body");
      expect(cleared.content).toBe(body);
      expect(cleared.metadata).not.toHaveProperty(key);
    },
  );
});

describe("setOgImageId", () => {
  it("sets OG image ID on entity", () => {
    const entity = createMockEntity(`---
title: Test Post
---

Content here`);

    const result = setOgImageId(entity, "new-og-image", "document");

    expect(result.id).toBe("test-entity-1");
    expect(extractOgImageId(result, "document")).toBe("new-og-image");
  });

  it("removes OG image when null", () => {
    const entity = createMockEntity(`---
title: Test Post
ogImageId: old-image
---

Content here`);

    const result = setOgImageId(entity, null, "document");

    expect(extractOgImageId(result, "document")).toBeUndefined();
  });
});

describe("setCoverImageId", () => {
  it("sets cover image ID on entity", () => {
    const entity = createMockEntity(`---
title: Test Post
---

Content here`);

    const result = setCoverImageId(entity, "new-cover-image", "document");

    expect(result.id).toBe("test-entity-1");
    expect(extractCoverImageId(result, "document")).toBe("new-cover-image");
  });

  it("removes cover image when null", () => {
    const entity = createMockEntity(`---
title: Test Post
coverImageId: old-image
---

Content here`);

    const result = setCoverImageId(entity, null, "document");

    expect(extractCoverImageId(result, "document")).toBeUndefined();
  });

  it("preserves other entity properties", () => {
    const entity = {
      id: "test-123",
      entityType: "blog",
      content: `---
title: Test
---

Content`,
      metadata: { slug: "test-post" },
    };

    const result = setCoverImageId(entity, "cover-img", "document");

    expect(result.id).toBe("test-123");
    expect(result.entityType).toBe("blog");
    expect(result.metadata).toEqual({ slug: "test-post" });
  });
});

describe("resolveEntityCoverImage", () => {
  function imageService(): ReturnType<
    ReturnType<typeof createMockShell>["getEntityService"]
  > {
    const shell = createMockShell();
    shell.addEntities([mockImageEntity]);
    return shell.getEntityService();
  }

  it("should resolve cover image from entity frontmatter", async () => {
    const entity = createMockEntity(`---
coverImageId: hero-image
---

# Test`);

    const result = await resolveEntityCoverImage(
      entity,
      imageService(),
      "document",
    );

    expect(result).not.toBeUndefined();
    expect(result?.url).toBe(TINY_PNG_DATA_URL);
    expect(result?.width).toBe(1);
    expect(result?.height).toBe(1);
  });

  it("resolves the cover image behind a fence with a trailing space", async () => {
    const entity = createMockEntity(
      "---\ncoverImageId: hero-image\n--- \n\n# Test",
    );

    const result = await resolveEntityCoverImage(
      entity,
      imageService(),
      "document",
    );

    expect(result?.url).toBe(TINY_PNG_DATA_URL);
  });

  it("should return undefined when no coverImageId in frontmatter", async () => {
    const entity = createMockEntity(`---
title: Test
---

# Test`);

    const result = await resolveEntityCoverImage(
      entity,
      imageService(),
      "document",
    );

    expect(result).toBeUndefined();
  });

  it("should return undefined when image entity does not exist", async () => {
    const entity = createMockEntity(`---
coverImageId: non-existent-image
---

# Test`);

    // The seeded store has no entity under this id.
    const result = await resolveEntityCoverImage(
      entity,
      imageService(),
      "document",
    );

    expect(result).toBeUndefined();
  });

  it("should return undefined for content without frontmatter", async () => {
    const entity = createMockEntity("# Just plain content");

    const result = await resolveEntityCoverImage(
      entity,
      imageService(),
      "document",
    );

    expect(result).toBeUndefined();
  });
});
