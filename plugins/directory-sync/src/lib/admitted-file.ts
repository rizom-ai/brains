import type { EntityFileStat, FileOperations } from "./file-operations";

interface RecordKey {
  entityType: string;
  id: string;
}

/** A file read after admission must still name the record its plan admitted. */
export function assertAdmittedDestination(
  found: RecordKey,
  admission: RecordKey,
): void {
  if (found.entityType !== admission.entityType || found.id !== admission.id)
    throw new Error("Directory import destination changed after admission");
}

/** An admitted asset file's stat, within the size limit and for its admitted record. */
export async function statAdmittedFile(
  fileOperations: Pick<FileOperations, "statEntityFile">,
  filePath: string,
  maxBytes: number | undefined,
  admission: RecordKey,
): Promise<EntityFileStat> {
  const file = await fileOperations.statEntityFile(filePath, maxBytes);
  assertAdmittedDestination(file, admission);
  return file;
}
