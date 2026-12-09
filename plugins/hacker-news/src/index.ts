import { createHackerNewsPackage } from "./plugin";

export {
  createHackerNewsPackage,
  hackerNewsConfigSchema,
  watchedDomains,
  type HackerNewsConfig,
  type HackerNewsConfigInput,
  type HackerNewsDeps,
  type HackerNewsState,
} from "./plugin";

/** Hacker News, as a brain composes it. */
const hackerNewsPackage: ReturnType<typeof createHackerNewsPackage> =
  createHackerNewsPackage();
export default hackerNewsPackage;
