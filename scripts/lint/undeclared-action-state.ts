/**
 * Refuse a component that keeps the state of its own work in loose pieces.
 *
 * Work that is waited for has a state: resting, running, done or failed. Kept
 * as a busy flag here and an error there, nothing says which of them can be
 * true together or which step may follow which, and each component answers
 * that again. `useAction` from @brains/app-ui-react holds that state for one
 * action; work with more states than that declares its own machine and moves
 * through `stepped`.
 *
 * The rule goes by what state setters do around the wait, never by what they
 * are called. It reports a `useState`
 *
 * - that is set before the wait and emptied after it, in a component whose
 *   failure goes to another `useState`;
 * - that is given the answer, where the failure goes to another `useState` and
 *   either is emptied for a new attempt, or the other says only that it failed;
 * - that is given one named state or text while the work goes on and another
 *   when it fails, without a declared machine between them.
 *
 * A flag that is only on or off passes, and so does a value that is put back
 * when it could not be stored.
 */

/** The part of a syntax node this rule reads. */
interface Node {
  readonly type: string;
  readonly range: readonly [number, number];
  readonly parent?: Node | null;
  readonly [key: string]: unknown;
}

interface Variable {
  readonly name: string;
  readonly identifiers: readonly Node[];
  readonly references: readonly { readonly identifier: Node }[];
}

interface Scope {
  readonly variables: readonly Variable[];
}

interface RuleContext {
  readonly sourceCode: {
    getDeclaredVariables(node: Node): readonly Variable[];
    getScope(node: Node): Scope;
  };
  report(problem: {
    node: Node;
    messageId: "loose" | "apart" | "undeclared";
    data: Record<string, string>;
  }): void;
}

type Visitor = Record<string, (node: Node) => void>;

/** Where in the work a setter is called; refused: the work never starts. */
type Moment = "refused" | "before" | "after" | "failure";

/** What a setter is given: nothing, a state by name or text, or anything else. */
type Given = "empty" | "named" | "other" | "stepped";

interface SetterCall {
  readonly call: Node;
  readonly action: Node;
  readonly moment: Moment;
  readonly given: Given;
}

const FUNCTIONS = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
]);

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && "type" in value;

const nodeAt = (node: Node, key: string): Node | undefined => {
  const value = node[key];
  return isNode(value) ? value : undefined;
};

const nodesAt = (node: Node, key: string): Node[] => {
  const value = node[key];
  return Array.isArray(value) ? value.filter(isNode) : [];
};

/** The node and what it is inside of, from the inside out. */
const outward = (node: Node | null | undefined): Node[] =>
  node ? [node, ...outward(node.parent)] : [];

const enclosingFunction = (node: Node): Node | undefined =>
  outward(node.parent).find(({ type }) => FUNCTIONS.has(type));

/** Every node inside this one that `found` accepts, itself included. */
function within(node: Node, found: (node: Node) => boolean): Node[] {
  const inside = Object.entries(node)
    .filter(([key]) => key !== "parent")
    .flatMap(([, value]) => (Array.isArray(value) ? value : [value]))
    .filter(isNode)
    .flatMap((child) => within(child, found));
  return found(node) ? [node, ...inside] : inside;
}

const isUseState = (node: Node): boolean => {
  const callee = nodeAt(node, "callee");
  return (
    node.type === "CallExpression" &&
    (callee?.["name"] === "useState" ||
      (callee?.type === "MemberExpression" &&
        nodeAt(callee, "property")?.["name"] === "useState"))
  );
};

/** `then`, `catch` or `finally`, for a callback given to one of them. */
function promiseCallback(
  callback: Node,
): { method: string; index: number; call: Node } | undefined {
  const call = callback.parent;
  const callee = call ? nodeAt(call, "callee") : undefined;
  if (call?.type !== "CallExpression" || callee?.type !== "MemberExpression")
    return undefined;
  const method = nodeAt(callee, "property")?.["name"];
  const index = nodesAt(call, "arguments").indexOf(callback);
  return typeof method === "string" &&
    ["then", "catch", "finally"].includes(method) &&
    index >= 0
    ? { method, index, call }
    : undefined;
}

/** The function that does the work a call is part of, past its callbacks. */
function actionOf(node: Node): Node | undefined {
  const around = enclosingFunction(node);
  return around && promiseCallback(around) ? actionOf(around) : around;
}

/** The node and what it is inside of, up to the function that does the work. */
function insideOf(node: Node, action: Node): Node[] {
  const path = outward(node);
  return path.slice(0, path.indexOf(action));
}

/**
 * When the work first waits: an await, or a promise with callbacks. A wait in
 * a branch that leaves the function is that branch's own.
 */
function firstWait(action: Node): number | undefined {
  const waits = within(
    action,
    (node) =>
      node.type === "AwaitExpression" ||
      (FUNCTIONS.has(node.type) && promiseCallback(node) !== undefined),
  ).filter(
    (node) => actionOf(node) === action && !leaves(insideOf(node, action)),
  );
  const starts = waits.map((node) => node.range[0]);
  return starts.length > 0 ? Math.min(...starts) : undefined;
}

/** Whether the branch a node is in leaves the function right after it. */
function leaves(inside: readonly Node[]): boolean {
  const block = inside.findIndex(({ type }) => type === "BlockStatement");
  const statement = inside[block - 1];
  const container = inside[block];
  if (!statement || !container || inside[block + 1]?.type !== "IfStatement")
    return false;
  const body = nodesAt(container, "body");
  return body
    .slice(body.indexOf(statement))
    .some(
      ({ type }) => type === "ReturnStatement" || type === "ThrowStatement",
    );
}

function momentOf(call: Node, action: Node, wait: number): Moment {
  const inside = insideOf(call, action);
  const failed = inside.some((node) => {
    if (node.type === "CatchClause") return true;
    const callback = FUNCTIONS.has(node.type)
      ? promiseCallback(node)
      : undefined;
    return (
      callback?.method === "catch" ||
      (callback?.method === "then" && callback.index === 1)
    );
  });
  if (failed) return "failure";
  // A setter given what is awaited is called once that came.
  if (call.range[1] > wait) return "after";
  return leaves(inside) ? "refused" : "before";
}

/** The name of a variable, or the path of a property such as `now.current`. */
const pathOf = (node: Node | undefined): string | undefined => {
  if (node?.type === "Identifier") return String(node["name"]);
  if (node?.type !== "MemberExpression") return undefined;
  const object = pathOf(nodeAt(node, "object"));
  const property = pathOf(nodeAt(node, "property"));
  return object && property ? `${object}.${property}` : undefined;
};

/** Whether a value comes from a declared machine: `stepped`, or its `next` or `take`. */
const isStepped = (node: Node): boolean =>
  within(node, (inner) => {
    if (inner.type !== "CallExpression") return false;
    const callee = nodeAt(inner, "callee");
    return (
      callee?.["name"] === "stepped" ||
      (callee?.type === "MemberExpression" &&
        ["next", "take"].includes(
          String(nodeAt(callee, "property")?.["name"]),
        ) &&
        nodesAt(inner, "arguments").length === 2)
    );
  }).length > 0;

/** Whether the function around a value took it from `stepped` before. */
function tookStep(value: Node): boolean {
  const path = pathOf(value);
  const around = enclosingFunction(value);
  return (
    path !== undefined &&
    around !== undefined &&
    within(around, (node) => {
      const [target, source] =
        node.type === "AssignmentExpression"
          ? [nodeAt(node, "left"), nodeAt(node, "right")]
          : [nodeAt(node, "id"), nodeAt(node, "init")];
      return pathOf(target) === path && !!source && isStepped(source);
    }).length > 0
  );
}

const STATE_KEYS = new Set(["kind", "status", "state", "phase", "stage"]);

function givenBy(argument: Node | undefined): Given {
  if (!argument) return "empty";
  if (argument.type === "Identifier" && argument["name"] === "undefined")
    return "empty";
  if (argument.type === "Literal") {
    const value = argument["value"];
    if (value === null || value === false || value === "") return "empty";
    return typeof value === "string" ? "named" : "other";
  }
  if (argument.type === "TemplateLiteral") return "named";
  if (argument.type === "ConditionalExpression") {
    const either = [
      givenBy(nodeAt(argument, "consequent")),
      givenBy(nodeAt(argument, "alternate")),
    ];
    return (
      (["stepped", "named", "other"] as const).find((given) =>
        either.includes(given),
      ) ?? "empty"
    );
  }
  if (argument.type === "ObjectExpression") {
    const named = nodesAt(argument, "properties").some(
      (property) =>
        STATE_KEYS.has(String(nodeAt(property, "key")?.["name"])) &&
        givenBy(nodeAt(property, "value")) === "named",
    );
    return named ? "named" : "other";
  }
  return isStepped(argument) || tookStep(argument) ? "stepped" : "other";
}

/** The parameter a setter's argument passes on, by its place. */
function passedOn(argument: Node | undefined, helper: Node): number {
  const names =
    argument?.type === "ObjectExpression"
      ? nodesAt(argument, "properties")
          .filter((property) =>
            STATE_KEYS.has(String(nodeAt(property, "key")?.["name"])),
          )
          .map((property) => nodeAt(property, "value")?.["name"])
      : [argument?.["name"]];
  return nodesAt(helper, "params").findIndex(
    (parameter) =>
      parameter["name"] !== undefined && names.includes(parameter["name"]),
  );
}

/** The variable a function of the component is kept in. */
function helperVariable(
  helper: Node,
  context: RuleContext,
): Variable | undefined {
  const declaration =
    helper.type === "FunctionDeclaration"
      ? helper
      : outward(helper).find(({ type }) => type === "VariableDeclarator");
  return declaration
    ? context.sourceCode.getDeclaredVariables(declaration)[0]
    : undefined;
}

/** Calls of a variable, wherever they are. */
const callsOf = (variable: Variable): Node[] =>
  variable.references.flatMap(({ identifier }) => {
    const call = identifier.parent;
    return call?.type === "CallExpression" &&
      nodeAt(call, "callee") === identifier
      ? [call]
      : [];
  });

/**
 * Where the work calls a setter, directly or through a function of the
 * component that does not wait itself.
 */
function setterCalls(
  setter: Variable,
  component: Node,
  context: RuleContext,
): SetterCall[] {
  return callsOf(setter).flatMap((call): SetterCall[] => {
    const action = actionOf(call);
    if (!action || action === component) return [];
    const argument = nodesAt(call, "arguments")[0];
    const wait = firstWait(action);
    if (wait !== undefined)
      return [
        {
          call,
          action,
          moment: momentOf(call, action, wait),
          given: givenBy(argument),
        },
      ];
    const helper = helperVariable(action, context);
    if (!helper) return [];
    const passed = passedOn(argument, action);
    return callsOf(helper).flatMap((outer): SetterCall[] => {
      const caller = actionOf(outer);
      const callerWait = caller && firstWait(caller);
      if (!caller || caller === component || callerWait === undefined)
        return [];
      const given =
        passed < 0
          ? givenBy(argument)
          : givenBy(nodesAt(outer, "arguments")[passed]);
      return [
        {
          call,
          action: caller,
          moment: momentOf(outer, caller, callerWait),
          given,
        },
      ];
    });
  });
}

const rule = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      loose:
        '"{{state}}" says that work is running and "{{failure}}" that it failed: one state kept in two places. Use useAction from @brains/app-ui-react, or declare a machine with defineStateMachine and move through stepped.',
      apart:
        '"{{state}}" gets the answer and "{{failure}}" the failure: one outcome kept in two places. Use useAction from @brains/app-ui-react, or declare a machine with defineStateMachine and move through stepped.',
      undeclared:
        '"{{state}}" moves between named states without a declared machine. Use useAction from @brains/app-ui-react, or declare a machine with defineStateMachine and move through stepped.',
    },
  },
  create(context: RuleContext): Visitor {
    /** The states of each component or hook, by the function that keeps them. */
    const kept = new Map<Node, { declared: Node; setter: Variable }[]>();
    return {
      CallExpression(node): void {
        const declared = node.parent;
        const component = enclosingFunction(node);
        const pattern = declared ? nodeAt(declared, "id") : undefined;
        if (!isUseState(node) || !declared || !component) return;
        if (pattern?.type !== "ArrayPattern") return;
        const name = nodesAt(pattern, "elements").at(-1)?.["name"];
        const setter = context.sourceCode
          .getDeclaredVariables(declared)
          .find((variable) => variable.name === name);
        if (!setter) return;
        kept.set(component, [
          ...(kept.get(component) ?? []),
          { declared, setter },
        ]);
      },
      "Program:exit"(): void {
        kept.forEach((states, component) => {
          const used = states.map((state) => ({
            ...state,
            calls: setterCalls(state.setter, component, context),
          }));
          used.forEach(({ declared, setter, calls }) => {
            const during = (
              moments: readonly Moment[],
              given: readonly Given[],
            ): Set<Node> =>
              new Set(
                calls
                  .filter(
                    (call) =>
                      moments.includes(call.moment) &&
                      given.includes(call.given),
                  )
                  .map(({ action }) => action),
              );
            const started = during(["before"], ["named", "other"]);
            const ended = during(["after", "failure"], ["empty"]);
            const running = [...started].filter((action) => ended.has(action));
            const failure = used.find(
              (other) =>
                other.setter !== setter &&
                other.calls.some(
                  ({ action, moment, given }) =>
                    running.includes(action) &&
                    (moment === "failure" ||
                      (moment === "after" && given !== "empty")),
                ),
            );
            const state = setter.name;
            if (failure) {
              context.report({
                node: declared,
                messageId: "loose",
                data: { state, failure: failure.setter.name },
              });
              return;
            }
            const answered = during(["after"], ["named", "other"]);
            const elsewhere = used.find(({ setter: other, calls: others }) => {
              const failing = others.filter(
                ({ action, moment, given }) =>
                  answered.has(action) &&
                  moment === "failure" &&
                  (given === "named" || given === "other"),
              );
              const actions = new Set(failing.map(({ action }) => action));
              if (other === setter || actions.size === 0) return false;
              const failed = new Set(failing.map(({ call }) => call));
              const saysOnlyThat = callsOf(other).every(
                (call) =>
                  failed.has(call) ||
                  givenBy(nodesAt(call, "arguments")[0]) === "empty",
              );
              const startsAnew = [...calls, ...others].some(
                ({ action, moment, given }) =>
                  actions.has(action) &&
                  (moment === "before" || moment === "after") &&
                  given === "empty",
              );
              return saysOnlyThat || startsAnew;
            });
            if (elsewhere) {
              context.report({
                node: declared,
                messageId: "apart",
                data: { state, failure: elsewhere.setter.name },
              });
              return;
            }
            const named = during(["before", "after"], ["named"]);
            const failedAs = during(["failure"], ["named"]);
            if ([...named].some((action) => failedAs.has(action)))
              context.report({
                node: declared,
                messageId: "undeclared",
                data: { state },
              });
          });
        });
      },
    };
  },
};

export default {
  meta: { name: "brains" },
  rules: { "undeclared-action-state": rule },
};
