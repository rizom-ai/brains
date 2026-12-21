/**
 * What an operator reads when a first connection was refused: in the startup
 * log, in sync status, in operational health and in Studio's Content sync.
 * It names what happened and every way forward, and fits a recorded issue.
 */
export const GIT_CONNECT_REFUSED =
  "Git sync is off: the content directory and the repository both hold content, so nothing was checked out or deleted. Choose in plugins.directory-sync.git.whenBothHaveContent: keep-brain (the brain's content becomes the repository's) or keep-repository (the repository's content replaces the brain's), or connect an empty repository. Then restart.";

/**
 * What an operator reads while the first connection has not reached the
 * repository: in sync status and in a failed sync's issue. The Git error
 * that kept it unreachable follows it.
 */
export const GIT_NOT_CONNECTED_YET =
  "Git sync is not connected yet: the repository could not be reached, at the first connection or since. The brain keeps working on its own content and tries again at every sync; when it reaches the repository, it connects as a first connection (see whenBothHaveContent).";
