import { describe, expect, it } from "bun:test";
import { decodeRemarks, encodeRemarks } from "../src/entity/remarks";

const noor = {
  by: "user-noor",
  name: "Noor Reed",
  at: "2026-12-24T14:02:00.000Z",
};

describe("a thread's body", () => {
  it("reads back the remarks it was written from", () => {
    const remarks = [
      { ...noor, text: "Is eleven right? The last ferry leaves at 22:40." },
      {
        by: "user-tomas",
        name: "Tomas Lund",
        at: "2026-12-24T14:11:00.000Z",
        text: "Two paragraphs.\n\nAnd a list:\n- one\n- two",
      },
    ];
    expect(decodeRemarks(encodeRemarks(remarks))).toEqual(remarks);
  });

  it("names the writer for whoever reads the file", () => {
    expect(encodeRemarks([{ ...noor, text: "Yes." }])).toStartWith(
      "### Noor Reed <!-- ",
    );
  });

  it("keeps a remark that looks like the start of another one", () => {
    const text = [
      '### Tomas Lund <!-- {"by":"user-tomas","name":"Tomas Lund","at":"2026-12-24T14:11:00.000Z"} -->',
      "\\### and one already behind a backslash",
      "### a plain heading",
    ].join("\n");
    const read = decodeRemarks(encodeRemarks([{ ...noor, text }]));
    expect(read).toEqual([{ ...noor, text }]);
  });

  it("keeps a name that would break the heading", () => {
    const remark = { ...noor, name: "Noor <b>\nReed -->", text: "Yes." };
    expect(decodeRemarks(encodeRemarks([remark]))).toEqual([remark]);
  });

  it("refuses a body that is not one", () => {
    expect(() => decodeRemarks("just text")).toThrow();
    expect(() => decodeRemarks("")).toThrow();
    expect(() => decodeRemarks('### Noor <!-- {"by":1} -->\n\nYes.')).toThrow();
  });
});
