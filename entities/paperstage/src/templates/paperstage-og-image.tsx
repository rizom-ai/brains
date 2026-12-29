import type { JSX } from "react";
import { z } from "@brains/sdk/entities";
import {
  createOgImageProvider,
  preferredSlug,
  type OgImageProviderFactory,
} from "@brains/media-page-composer";
import {
  paperstageMetadataSchema,
  parsePaperstage,
} from "@brains/paperstage-format";

export const PAPERSTAGE_OG_IMAGE_ATTACHMENT_TYPE = "og-image";

/** What the social card shows. */
export const paperstageOgImageSchema: z.ZodObject<{
  title: z.ZodString;
  description: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  event: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  brandLabel: z.ZodDefault<z.ZodNullable<z.ZodString>>;
  screens: z.ZodDefault<z.ZodNullable<z.ZodNumber>>;
  stage: z.ZodDefault<z.ZodString>;
}> = z.object({
  title: z.string().min(1),
  description: z.string().nullable().default(null),
  event: z.string().nullable().default(null),
  brandLabel: z.string().nullable().default(null),
  screens: z.number().int().nonnegative().nullable().default(null),
  stage: z.string().default("paper"),
});

type OgData = z.output<typeof paperstageOgImageSchema>;

const STAGE_COLOURS: Record<
  string,
  {
    paper: string;
    lamp: string;
    edge: string;
    ink: string;
    soft: string;
    accent: string;
    ridge: string;
  }
> = {
  paper: {
    paper: "#f1e3c6",
    lamp: "#fff7e6",
    edge: "#c9a874",
    ink: "#1d1611",
    soft: "#4a3a2c",
    accent: "#a8281e",
    ridge: "#493628",
  },
  night: {
    paper: "#2b2118",
    lamp: "#5a3f22",
    edge: "#0d0906",
    ink: "#f3e6cc",
    soft: "#cbb58e",
    accent: "#e2763c",
    ridge: "#050302",
  },
  site: {
    paper: "#f2eee8",
    lamp: "#ffffff",
    edge: "#d9d2c6",
    ink: "#1a1625",
    soft: "#6b6477",
    accent: "#e87722",
    ridge: "#1a1625",
  },
};

const RIDGES =
  "M0 300 L0 200 C60 190 110 130 170 135 C240 140 260 200 330 190 C410 180 430 100 510 95 C580 90 610 170 680 175 C760 180 790 120 860 115 C930 110 960 180 1040 185 C1110 190 1160 150 1200 150 L1200 300 Z";

/** The social card: the paperstage's curtain, on its stage. */
export function PaperstageOgCard(props: unknown): JSX.Element {
  const data: OgData = paperstageOgImageSchema.parse(props);
  const c = STAGE_COLOURS[data.stage] ?? STAGE_COLOURS["paper"];
  const meta = [data.event, data.screens ? `${data.screens} screens` : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <div
      style={{
        width: 1200,
        height: 630,
        position: "relative",
        overflow: "hidden",
        background: `radial-gradient(ellipse 75% 65% at 50% 42%, ${c?.lamp} 0%, ${c?.paper} 55%, ${c?.edge} 100%)`,
        color: c?.ink,
        fontFamily: "var(--font-heading, Georgia, serif)",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        textAlign: "center",
        padding: "0 120px",
      }}
    >
      <svg
        viewBox="0 0 1200 300"
        preserveAspectRatio="none"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          width: "100%",
          height: 220,
          opacity: 0.35,
        }}
        aria-hidden="true"
      >
        <path d={RIDGES} fill={c?.ridge} />
      </svg>
      <div
        style={{
          position: "relative",
          fontSize: 26,
          letterSpacing: "0.18em",
          textTransform: "uppercase",
          color: c?.accent,
          marginBottom: 28,
          fontFamily: "var(--font-sans, system-ui, sans-serif)",
        }}
      >
        {data.brandLabel ?? "Paperstage"}
      </div>
      <div
        style={{
          position: "relative",
          fontSize: data.title.length > 40 ? 72 : 96,
          lineHeight: 1.02,
          letterSpacing: "-0.015em",
        }}
      >
        {data.title}
      </div>
      {data.description !== null && (
        <div
          style={{
            position: "relative",
            fontSize: 30,
            lineHeight: 1.35,
            color: c?.soft,
            marginTop: 28,
            maxWidth: 880,
            fontFamily: "var(--font-sans, system-ui, sans-serif)",
          }}
        >
          {data.description}
        </div>
      )}
      {meta && (
        <div
          style={{
            position: "relative",
            fontSize: 24,
            color: c?.soft,
            marginTop: 36,
            fontFamily: "var(--font-sans, system-ui, sans-serif)",
          }}
        >
          {meta}
        </div>
      )}
    </div>
  );
}

/** A paperstage as the card's provider reads it. */
const paperstageRecordSchema = z.object({
  id: z.string(),
  entityType: z.literal("paperstage"),
  content: z.string(),
  contentHash: z.string(),
  created: z.string(),
  updated: z.string(),
  visibility: z.enum(["public", "restricted", "shared"]),
  metadata: paperstageMetadataSchema,
});

/** Renders a paperstage's social card as its og-image attachment. */
export const createPaperstageOgImageProvider: OgImageProviderFactory =
  createOgImageProvider({
    sourceEntityType: "paperstage",
    entitySchema: paperstageRecordSchema,
    attachmentType: PAPERSTAGE_OG_IMAGE_ATTACHMENT_TYPE,
    templateName: "paperstage:og-image",
    buildContent: (paperstage, helpers) => {
      const { metadata } = paperstage;
      const screens = parsePaperstage(paperstage.content).screens.filter(
        (screen) => screen.title,
      ).length;
      return {
        title: metadata.title,
        ...(metadata.description !== undefined && {
          description: metadata.description,
        }),
        ...(metadata.event !== undefined && { event: metadata.event }),
        ...(screens > 0 && { screens }),
        stage: metadata.stage ?? "paper",
        ...(helpers.brandLabel ? { brandLabel: helpers.brandLabel } : {}),
      };
    },
    pageTitle: (content) => content.title,
    slug: (paperstage) =>
      preferredSlug(paperstage.metadata.slug, paperstage.metadata.title),
  });
