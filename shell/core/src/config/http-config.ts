import { z } from "@brains/utils/zod";
import {
  DEFAULT_TRUSTED_PROXY,
  trustedProxySchema,
} from "@brains/utils/network";

/**
 * The `http` section of brain.yaml: how the runtime's one listener serves.
 * The port is brain.yaml's top-level `port`; preview shares it, chosen by
 * the request's host.
 */
export const httpSettingsSchema: z.ZodObject<
  {
    enabled: z.ZodOptional<z.ZodBoolean>;
    preview: z.ZodOptional<z.ZodBoolean>;
    previewRequiresLogin: z.ZodOptional<z.ZodBoolean>;
    hostname: z.ZodOptional<z.ZodString>;
    productionDistDir: z.ZodOptional<z.ZodString>;
    previewDistDir: z.ZodOptional<z.ZodString>;
    sharedImagesDir: z.ZodOptional<z.ZodString>;
    edgeCacheSeconds: z.ZodOptional<z.ZodNumber>;
    proxy: z.ZodOptional<typeof trustedProxySchema>;
  },
  z.core.$strict
> = z.strictObject({
  enabled: z
    .boolean()
    .optional()
    .describe(
      "Serve HTTP; defaults to whether the selected bundles host the web surface",
    ),
  preview: z
    .boolean()
    .optional()
    .describe(
      "Serve the preview site; defaults to whether a site builder runs",
    ),
  previewRequiresLogin: z
    .boolean()
    .optional()
    .describe(
      "Limit the preview, including drafts, to signed-in admins. Set false to share it publicly.",
    ),
  hostname: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe("Bind address; use 127.0.0.1 for isolated local tests"),
  productionDistDir: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Directory of the production site, when no site builder writes it",
    ),
  previewDistDir: z
    .string()
    .min(1)
    .optional()
    .describe("Directory of the preview site, when no site builder writes it"),
  sharedImagesDir: z
    .string()
    .min(1)
    .optional()
    .describe("Preview image directory, outside the production site"),
  edgeCacheSeconds: z
    .number()
    .int()
    .min(1)
    .max(86_400)
    .optional()
    .describe(
      "Seconds a CDN edge may keep a production site page (CDN-Cache-Control, e.g. 300); pair with a purge provider. Absent: no edge directive",
    ),
  proxy: trustedProxySchema
    .optional()
    .describe(
      "What is in front of the brain, so which header names a visitor for per-visitor limits: cloudflare (default, the generated deployment), reverse-proxy (a proxy that sets X-Forwarded-For, without Cloudflare) or none (exposed directly)",
    ),
});

export type HttpSettings = z.output<typeof httpSettingsSchema>;

/** The shell's resolved HTTP host configuration. */
export const httpHostConfigSchema: z.ZodObject<
  {
    enabled: z.ZodDefault<z.ZodBoolean>;
    preview: z.ZodDefault<z.ZodBoolean>;
    previewRequiresLogin: z.ZodDefault<z.ZodBoolean>;
    hostname: z.ZodOptional<z.ZodString>;
    productionDistDir: z.ZodOptional<z.ZodString>;
    previewDistDir: z.ZodOptional<z.ZodString>;
    sharedImagesDir: z.ZodOptional<z.ZodString>;
    edgeCacheSeconds: z.ZodOptional<z.ZodNumber>;
    proxy: z.ZodDefault<typeof trustedProxySchema>;
    port: z.ZodDefault<z.ZodNumber>;
  },
  z.core.$strict
> = httpSettingsSchema.extend({
  enabled: z.boolean().default(false),
  preview: z.boolean().default(true),
  previewRequiresLogin: z.boolean().default(true),
  proxy: trustedProxySchema.default(DEFAULT_TRUSTED_PROXY),
  port: z.number().default(8080).describe("Port of the production listener"),
});

export type HttpHostConfig = z.output<typeof httpHostConfigSchema>;
export type HttpHostConfigInput = z.input<typeof httpHostConfigSchema>;
