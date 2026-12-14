import { createEmailInterface } from "./email-interface";

export type { SmtpMessage, SmtpTransport, SmtpTransportFactory } from "./smtp";
export {
  inboundEmailSchema,
  type InboundEmail,
  type InboundEmailAddress,
  type InboundEmailSender,
} from "@brains/contracts";
export type {
  EmailImapConfig,
  EmailImapConfigInput,
  InboundEmailClient,
  InboundEmailClientFactory,
  InboundEmailCursor,
  InboundEmailMailboxStatus,
  InboundEmailSelectedMailbox,
  InboundEmailSelection,
  InboundEmailSourceMessage,
} from "./inbound-email";
export { createInboundEmailSourceRef } from "./inbound-email";
export type { InboundEmailSleep } from "./inbound-supervisor";
export {
  emailConfigSchema,
  type EmailConfig,
  type EmailConfigInput,
} from "./config";
export {
  createEmailInterface,
  shouldRedactDelivery,
  type EmailInterfaceDefinition,
  type EmailInterfaceDependencies,
  type EmailSendResult,
} from "./email-interface";

/** The Email interface, with its real Resend, SMTP and IMAP collaborators. */
const emailInterface: ReturnType<typeof createEmailInterface> =
  createEmailInterface();

export default emailInterface;
