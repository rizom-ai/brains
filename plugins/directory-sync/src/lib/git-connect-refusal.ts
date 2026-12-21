/**
 * What an operator reads when a first connection was refused: in the startup
 * log, in sync status, in operational health and in Studio's Content sync.
 * It names what happened and every way forward, and fits a recorded issue.
 */
export const GIT_CONNECT_REFUSED =
  "Git sync is off: the content directory and the repository both hold content, so nothing was checked out or deleted. Choose in plugins.directory-sync.git.whenBothHaveContent: keep-brain (the brain's content becomes the repository's) or keep-repository (the repository's content replaces the brain's), or connect an empty repository. Then restart.";
