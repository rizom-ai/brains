export {
  actionBoardConfigSchema,
  actionBoardPackage,
  type ActionBoardConfig,
  type ActionBoardConfigInput,
  type ActionBoardState,
} from "./plugin";
export { BOARD_WORKSPACE_ID, registerBoardWorkspace } from "./board-workspace";
export type { BoardWorkspaceDeps } from "./board-scope";
export {
  boardContextOf,
  type BoardContext,
  type BoardEntityService,
} from "./board-context";
