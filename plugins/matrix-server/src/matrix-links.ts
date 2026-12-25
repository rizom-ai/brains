import { matrixUserIdSchema, type AuthIdentityDetail } from "@brains/contracts";
import { z } from "@brains/utils/zod";

/** A link waiting to be opened: whose it is, for which account, until when. */
export const matrixLinkStateSchema: z.ZodObject<{
  userId: z.ZodString;
  matrixUserId: z.ZodString;
  expiresAt: z.ZodNumber;
}> = z.object({
  userId: z.string().min(1),
  matrixUserId: z.string().min(1),
  expiresAt: z.number(),
});

export type MatrixLinkState = z.output<typeof matrixLinkStateSchema>;

/**
 * The Matrix account an identity stands for; none for anything else, or for
 * one that is gone. Its label is a name for people, which only for identities
 * kept without their account can be the id itself.
 */
export function matrixIdOf(
  identity: Pick<
    AuthIdentityDetail,
    "type" | "revokedAt" | "subject" | "label"
  >,
): string | undefined {
  if (identity.type !== "matrix" || identity.revokedAt) return undefined;
  return matrixUserIdSchema.safeParse(identity.subject ?? identity.label).data;
}

/** Where the one-time link points; the brain serves it. */
export const MATRIX_LINK_PATH = "/matrix/link";

export interface MatrixLinksDeps {
  serverName: string;
  publicBaseUrl: string;
  /** How long a link stays valid. */
  ttlMs: number;
  now(): number;
  store: {
    get(token: string): Promise<MatrixLinkState | null>;
    set(token: string, value: MatrixLinkState): Promise<void>;
    delete(token: string): Promise<boolean>;
  };
  /** Send a direct message from the brain's bot to a Matrix account. */
  send(matrixUserId: string, body: string): Promise<void>;
  /** Record the account as a verified identity of the person. */
  attach(input: { userId: string; matrixUserId: string }): Promise<void>;
}

/**
 * Linking a person's Matrix account from another homeserver. The brain's
 * bot sends that account a one-time link; opening it while signed in to the
 * brain as the same person proves they hold both, and the brain records the
 * account as theirs.
 */
export class MatrixLinks {
  private readonly deps: MatrixLinksDeps;

  constructor(deps: MatrixLinksDeps) {
    this.deps = deps;
  }

  async start(input: { userId: string; matrixUserId: string }): Promise<void> {
    const { data: matrixUserId } = matrixUserIdSchema.safeParse(
      input.matrixUserId,
    );
    if (!matrixUserId) {
      throw new Error("Enter a full Matrix id, like @name:server");
    }
    if (matrixUserId.endsWith(`:${this.deps.serverName}`)) {
      throw new Error("Accounts on this brain's own server are already yours");
    }
    const token = crypto.randomUUID().replaceAll("-", "");
    await this.deps.store.set(token, {
      userId: input.userId,
      matrixUserId,
      expiresAt: this.deps.now() + this.deps.ttlMs,
    });
    const link = `${this.deps.publicBaseUrl}${MATRIX_LINK_PATH}?token=${token}`;
    await this.deps.send(
      matrixUserId,
      `Someone asked to link this Matrix account to their account on ${this.deps.serverName}. If that was you, open this link while signed in there:\n\n${link}\n\nIf it was not you, ignore this message.`,
    );
  }

  async complete(input: { token: string; userId: string }): Promise<void> {
    const held = await this.deps.store.get(input.token);
    if (held?.userId !== input.userId || held.expiresAt <= this.deps.now()) {
      throw new Error("This link is no longer valid; ask for a new one");
    }
    await this.deps.store.delete(input.token);
    await this.deps.attach({
      userId: held.userId,
      matrixUserId: held.matrixUserId,
    });
  }
}

/**
 * The page a link opens: a signed-out visitor signs in first and comes
 * back; a signed-in person is linked and returned to their Matrix page.
 */
export function linkRouteHandler(deps: {
  resolveUserId(request: Request): Promise<string | undefined>;
  complete(input: { token: string; userId: string }): Promise<void>;
  workspacePath: string;
}): (request: Request) => Promise<Response> {
  return async (request): Promise<Response> => {
    const url = new URL(request.url);
    const userId = await deps.resolveUserId(request);
    if (!userId) {
      return redirect(
        `/login?return_to=${encodeURIComponent(`${url.pathname}${url.search}`)}`,
      );
    }
    const token = url.searchParams.get("token") ?? "";
    const outcome = await deps.complete({ token, userId }).then(
      () => "linked",
      () => "failed",
    );
    // The page may already carry a query, as an Account section does.
    const page = new URL(deps.workspacePath, url.origin);
    page.searchParams.set("link", outcome);
    return redirect(`${page.pathname}${page.search}`);
  };
}

function redirect(location: string): Response {
  return new Response(null, {
    status: 302,
    headers: { location, "cache-control": "no-store" },
  });
}
