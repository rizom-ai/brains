import { AsyncLocalStorage } from "node:async_hooks";
import type { ActorRef } from "@brains/contracts";
import type { Caller, CallerAccess } from "@brains/content-service";
import type { ToolContext } from "@brains/mcp-service";
import type {
  OperatorCallScope,
  OperatorRunAs,
} from "../operator/operator-context-runtime";
import type { ServicePluginContext } from "./context";
import {
  anonymousCaller,
  packageSelfCall,
  toolCaller,
  type PackageCall,
} from "./job-authority";

/**
 * Who a slot's `entities` acts as right now: the access it reads and writes
 * at, and whom a write is attributed to.
 */
export interface ServiceCall extends PackageCall {
  /** Who a job started now is admitted as; unset, the package itself. */
  readonly caller?: Caller | undefined;
  /** The account the caller signed in as, when it has one. */
  account?(): Promise<AccountHolder | undefined>;
  readonly eventContext: {
    readonly actor: ActorRef;
    readonly interfaceType?: string;
  };
}

/** An account the runtime vouches for, and the browser session it came through. */
export interface AccountHolder {
  readonly userId: string;
  /** Set when the caller came through a browser session of this account. */
  readonly sessionUserId?: string | undefined;
}

/**
 * The calls a service package acts in: the caller of the tool, route, job
 * or operator callback that is running, and the tool call that carries it.
 */
export class ServiceCalls {
  /** The caller a slot's `entities` acts as inside a tool or a running job. */
  private readonly calls = new AsyncLocalStorage<ServiceCall>();
  /** The tool call that is running, if one is. */
  public readonly toolContext: AsyncLocalStorage<ToolContext> =
    new AsyncLocalStorage<ToolContext>();
  private readonly id: string;
  private readonly getContext: () => ServicePluginContext;

  public constructor(id: string, getContext: () => ServicePluginContext) {
    this.id = id;
    this.getContext = getContext;
  }

  /** Run `run` as `call`. */
  public run<T>(call: ServiceCall, run: () => T): T {
    return this.calls.run(call, run);
  }

  /** The call that is running, if one is. */
  public getStore(): ServiceCall | undefined {
    return this.calls.getStore();
  }

  /** A call as `caller`; its access is admitted once, when first used. */
  public serviceCall(
    caller: Caller,
    call: Pick<ServiceCall, "account" | "eventContext">,
  ): ServiceCall {
    const context = this.getContext();
    let admitted: Promise<CallerAccess> | undefined;
    return {
      access: () => (admitted ??= context.jobAuthority.access(caller)),
      caller,
      ...call,
    };
  }

  /** A tool call acts as its caller. */
  public toolCall(toolContext: ToolContext): ServiceCall {
    const { actor } = toolContext;
    return this.serviceCall(toolCaller(toolContext), {
      // A tool call carries no browser session, so its account is unbound.
      account: async () =>
        actor.kind === "user" ? { userId: actor.userId } : undefined,
      eventContext: {
        actor: toolContext.actor,
        interfaceType: toolContext.interfaceType,
      },
    });
  }

  /**
   * An operator callback runs as the operator who called it, so every
   * capability the package holds, its slots' `entities` included, acts as
   * them; a Dashboard viewer nobody signed in is held to public.
   */
  public readonly asOperator: OperatorRunAs = (scope, run) =>
    this.calls.run(this.operatorCall(scope), run);

  /** An operator's call. */
  private operatorCall(scope: OperatorCallScope): ServiceCall {
    const caller: Caller = scope.caller
      ? {
          actor: scope.actor ?? scope.caller.ref,
          permissionLevel: scope.caller.permission,
        }
      : anonymousCaller(this.id);
    const userId = scope.caller?.actor.id;
    return this.serviceCall(caller, {
      // A Studio operator acts through a browser session of their own
      // account, so a claim they make binds that session; a Dashboard
      // viewer's account is theirs to read, with no session bound.
      account: async () =>
        userId === undefined
          ? undefined
          : scope.browserSession
            ? { userId, sessionUserId: userId }
            : { userId },
      eventContext: { actor: caller.actor, interfaceType: scope.interfaceType },
    });
  }

  /** A route call acts as its caller. */
  public routeCall(caller: Caller, request: Request): ServiceCall {
    const context = this.getContext();
    let session: Promise<AccountHolder | undefined> | undefined;
    return this.serviceCall(caller, {
      // The browser session the request came with, resolved by the runtime;
      // the package never sees sessions.
      account: () =>
        (session ??= (async (): Promise<AccountHolder | undefined> => {
          const principal = await context.auth.get()?.resolveSession(request);
          return principal
            ? { userId: principal.userId, sessionUserId: principal.userId }
            : undefined;
        })()),
      eventContext: { actor: caller.actor },
    });
  }

  /** Inside a tool or a running job, its caller; anywhere else, this package. */
  public currentCall(): ServiceCall {
    return this.calls.getStore() ?? this.packageCall();
  }

  /** The package itself, at its own grant. */
  public packageCall(): ServiceCall {
    const context = this.getContext();
    return {
      ...packageSelfCall(context.jobAuthority),
      eventContext: { actor: { kind: "service", serviceId: this.id } },
    };
  }
}
