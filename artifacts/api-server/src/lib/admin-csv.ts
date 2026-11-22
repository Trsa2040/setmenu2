import type { Response } from "express";

type CsvCell = string | number | bigint | boolean | Date | null | undefined;
type CsvOptions<Key extends string> = {
  identifiers?: readonly Key[];
  numeric?: readonly Key[];
  verbatim?: readonly Key[];
};

function westernDigits(value: string) {
  return value.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) & 0xf));
}

function quote(value: string) {
  return `"${value.replaceAll('"', '""')}"`;
}

export function adminCsv<Key extends string>(
  columns: readonly Key[],
  rows: readonly Record<Key, CsvCell>[],
  { identifiers = [], numeric = [], verbatim = [] }: CsvOptions<Key> = {},
): Buffer {
  const identifierSet = new Set(identifiers);
  const numericSet = new Set(numeric);
  const verbatimSet = new Set(verbatim);
  const records = rows.map((row) => columns.map((column) => {
    const cell = row[column];
    if (cell == null) return '""';
    if (cell instanceof Date) return quote(cell.toISOString());
    if (typeof cell !== "string") return quote(String(cell));
    const value = verbatimSet.has(column) ? cell : westernDigits(cell);
    if (numericSet.has(column) && /^-?\d+(?:\.\d+)?$/.test(value)) return quote(value);
    // CSV quoting alone doesn't stop spreadsheets from treating text as a formula.
    const dangerous = /^[\s\p{Cf}]*[=+\-@＝＋－＠]|^[\r\n\t]/u.test(value);
    return quote(value && (identifierSet.has(column) || dangerous) ? `'${value}` : value);
  }).join(","));

  return Buffer.from(`\uFEFF${[columns.join(","), ...records].join("\r\n")}\r\n`, "utf8");
}

export function sendAdminCsv(res: Response, name: "restaurants" | "owners" | "invoices", content: Buffer) {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(content);
}
