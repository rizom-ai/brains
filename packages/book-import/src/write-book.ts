import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { atomicWriteTempPath } from "@brains/utils/atomic-write";
import { isErrnoException } from "@brains/utils/predicates";
import { bookPaths, type BookFile } from "./render-book";

/** Move a file or folder; one that is not there has nothing to move. */
async function moveIfThere(from: string, to: string): Promise<void> {
  await rename(from, to).catch((error: unknown) => {
    if (!isErrnoException(error) || error.code !== "ENOENT") throw error;
  });
}

/**
 * Replace one book and its sections under brain-data with its rendered files.
 * Sections the book no longer has disappear; other books are untouched. The
 * new files are written beside the old, which stay until all are there: the
 * old may be what the new were read from.
 */
export async function writeBook(
  brainData: string,
  bookSlug: string,
  files: BookFile[],
): Promise<void> {
  const paths = bookPaths(bookSlug);
  const stray = files.find(
    (file) =>
      file.path !== paths.book && !file.path.startsWith(`${paths.sections}/`),
  );
  if (stray) {
    throw new Error(
      `${stray.path} is outside ${paths.book} and ${paths.sections}`,
    );
  }

  const book = join(brainData, paths.book);
  const sections = join(brainData, paths.sections);
  const newBook = atomicWriteTempPath(book);
  const newSections = atomicWriteTempPath(sections);
  const oldSections = atomicWriteTempPath(sections);
  try {
    await mkdir(newSections, { recursive: true });
    // Every write has ended before a failure clears the new files away.
    const written = await Promise.allSettled(
      files.map(async (file) => {
        const target =
          file.path === paths.book
            ? newBook
            : join(newSections, relative(paths.sections, file.path));
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, file.markdown);
      }),
    );
    const failed = written.find(({ status }) => status === "rejected");
    if (failed?.status === "rejected") throw failed.reason;
    await moveIfThere(sections, oldSections);
    try {
      await rename(newSections, sections);
      await moveIfThere(newBook, book);
    } catch (error) {
      await rm(sections, { recursive: true, force: true });
      await moveIfThere(oldSections, sections);
      throw error;
    }
    await rm(oldSections, { recursive: true, force: true });
  } finally {
    await Promise.all(
      [newBook, newSections].map((path) =>
        rm(path, { recursive: true, force: true }),
      ),
    );
  }
}
