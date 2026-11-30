import type { EnvVarDecl } from "@brains/utils/env-schema";

/**
 * Env vars consumed via brain.yaml interpolation for the brain's mail. Each
 * MAIL_* variable is also read under its former SETUP_EMAIL_* name until
 * 0.3.0 (@brains/utils/env-aliases).
 */
export const emailEnvSchema: EnvVarDecl[] = [
  {
    name: "MAIL_TO",
    required: true,
    sensitive: true,
    description:
      "The owner's address: the first setup link and notifications go here",
  },
  {
    name: "MAIL_API_KEY",
    required: true,
    sensitive: true,
    description: "The Resend API key the brain's mail is sent with",
  },
  {
    name: "MAIL_FROM",
    required: true,
    sensitive: true,
    description:
      "The address the brain's mail is sent from; the brain's name goes before it",
  },
  {
    name: "IMAP_USER",
    sensitive: true,
    description: "Optional inbound mailbox credential",
  },
  { name: "IMAP_PASSWORD", sensitive: true },
];
