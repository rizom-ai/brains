import { describe, expect, it } from "bun:test";
import { posix, win32 } from "node:path";
import { OutsideFolderError, pathInFolder } from "../src/folder/path-in";

describe("a path the brain names, in the folder", () => {
  it("is refused where it could leave the folder, on any system", () => {
    for (const [root, paths] of [
      ["/home/ada/brain", posix],
      ["C:\\Users\\ada\\brain", win32],
    ] as const)
      for (const path of ["../x.md", "post/../../x.md", "/x.md", "..\\x.md"])
        expect(() => pathInFolder(root, path, paths)).toThrow(
          OutsideFolderError,
        );
  });

  it("is refused on Windows where its name holds another drive", () => {
    const root = "C:\\Users\\ada\\brain";

    for (const path of ["D:x.md", "post/D:x.md", "D:/x.md", "D:/a/x.md"])
      expect(() => pathInFolder(root, path, win32)).toThrow(OutsideFolderError);
    expect(pathInFolder(root, "post/x.md", win32)).toBe(
      "C:\\Users\\ada\\brain\\post\\x.md",
    );
  });

  it("keeps a colon in a name elsewhere, where it means nothing", () => {
    expect(pathInFolder("/home/ada/brain", "Q: why.md", posix)).toBe(
      "/home/ada/brain/Q: why.md",
    );
  });
});
