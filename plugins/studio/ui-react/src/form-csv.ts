/**
 * Sheets as CSV, the one format every spreadsheet app opens and saves
 * (docs/plans/form-from-files.md). Written with commas and a byte-order
 * mark, so Excel reads non-Latin text as UTF-8; read with whichever of
 * comma, semicolon or tab the sheet's first line uses, as apps save them
 * differently by language.
 */

const BOM = "﻿";

function quoted(cell: string): string {
  return /[",\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}

/** Rows of cells as CSV text. */
export function writeCsv(rows: readonly (readonly string[])[]): string {
  return `${BOM}${rows.map((row) => row.map(quoted).join(",")).join("\r\n")}\r\n`;
}

/** The separator a sheet uses: the one its first line holds most of,
 * outside quotes. */
function separatorOf(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const unquoted = firstLine.replace(/"[^"]*"/g, "");
  const count = (separator: string): number =>
    unquoted.split(separator).length - 1;
  return [",", ";", "\t"].reduce((best, separator) =>
    count(separator) > count(best) ? separator : best,
  );
}

interface Reading {
  rows: string[][];
  row: string[];
  cell: string;
  quoted: boolean;
}

/** CSV text as rows of cells; empty lines at its end are left out. */
export function readCsv(input: string): string[][] {
  const text = input.startsWith(BOM) ? input.slice(1) : input;
  const separator = separatorOf(text);
  const chars = [...text];
  const endCell = (state: Reading): Reading => ({
    ...state,
    row: [...state.row, state.cell],
    cell: "",
  });
  const endRow = (state: Reading): Reading => {
    const ended = endCell(state);
    return { ...ended, rows: [...ended.rows, ended.row], row: [] };
  };
  const read = chars.reduce<Reading & { skip: boolean }>(
    (state, char, index) => {
      if (state.skip) return { ...state, skip: false };
      if (state.quoted) {
        if (char !== '"') return { ...state, cell: state.cell + char };
        if (chars[index + 1] === '"')
          return { ...state, cell: `${state.cell}"`, skip: true };
        return { ...state, quoted: false };
      }
      if (char === '"') return { ...state, quoted: true };
      if (char === separator) return { ...endCell(state), skip: false };
      if (char === "\r")
        return { ...endRow(state), skip: chars[index + 1] === "\n" };
      if (char === "\n") return { ...endRow(state), skip: false };
      return { ...state, cell: state.cell + char };
    },
    { rows: [], row: [], cell: "", quoted: false, skip: false },
  );
  const rows =
    read.cell !== "" || read.row.length > 0 ? endRow(read).rows : read.rows;
  const filled = rows.map((row) => row.some((cell) => cell !== ""));
  const lastFilled = filled.lastIndexOf(true);
  return rows.slice(0, lastFilled + 1);
}
