import { describe, expect, test } from "bun:test";
import { readCsv, writeCsv } from "./form-csv";

describe("a CSV sheet", () => {
  test("is written with quotes where a cell needs them, and a mark Excel reads as UTF-8", () => {
    expect(
      writeCsv([
        ["key", "Answer", "Brand type: The Cartographer [identity/seeking]"],
        ["q1/a", 'Curiosity: "more", always', "2"],
        ["q1/b", "Two\nlines", ""],
      ]),
    ).toBe(
      '﻿key,Answer,Brand type: The Cartographer [identity/seeking]\r\nq1/a,"Curiosity: ""more"", always",2\r\nq1/b,"Two\nlines",\r\n',
    );
  });

  test("reads back what it wrote", () => {
    const rows = [
      ["key", "Answer", "品牌類型"],
      ["q1/a", 'Curiosity: "more", always', "2"],
      ["q1/b", "Two\nlines", ""],
    ];
    expect(readCsv(writeCsv(rows))).toEqual(rows);
  });

  test("reads a sheet saved with semicolons, as Excel does in some languages", () => {
    expect(readCsv('key;Answer;X\nq1/a;"a; b";3\n')).toEqual([
      ["key", "Answer", "X"],
      ["q1/a", "a; b", "3"],
    ]);
  });

  test("reads a sheet saved with tabs", () => {
    expect(readCsv("key\tAnswer\nq1/a\tCuriosity")).toEqual([
      ["key", "Answer"],
      ["q1/a", "Curiosity"],
    ]);
  });

  test("leaves out empty lines at its end", () => {
    expect(readCsv("a,b\r\n1,2\r\n\r\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
});
