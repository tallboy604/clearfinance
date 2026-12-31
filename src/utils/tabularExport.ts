import * as XLSX from "xlsx";
import { downloadBlobFile } from "./download";

export function escapeDelimitedCell(val: string | number): string {
  const s = String(val);
  if (
    s.includes(",") ||
    s.includes('"') ||
    s.includes("\n") ||
    s.includes("\t")
  ) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function serializeDelimitedRows(
  rows: Array<Array<string | number>>,
  delimiter: "," | "\t",
): string {
  return rows
    .map((row) => row.map((cell) => escapeDelimitedCell(cell)).join(delimiter))
    .join("\n");
}

export function downloadCsvRows(
  rows: Array<Array<string | number>>,
  filename: string,
): void {
  const csv = serializeDelimitedRows(rows, ",");
  downloadBlobFile(csv, filename, "text/csv;charset=utf-8;");
}

export function downloadXlsxRows(
  rows: Array<Array<string | number>>,
  filename: string,
  sheetName = "Transactions",
): void {
  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  if (rows.length > 0) {
    const colCount = rows[0].length;
    const widths: Array<{ wch: number }> = [];
    for (let c = 0; c < colCount; c += 1) {
      let maxLen = 10;
      for (let r = 0; r < rows.length; r += 1) {
        const val = rows[r]?.[c];
        const len = val !== undefined && val !== null ? String(val).length : 0;
        if (len > maxLen) maxLen = len;
      }
      widths.push({ wch: Math.min(maxLen + 3, 48) });
    }
    worksheet["!cols"] = widths;
  }
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  const out = XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
  }) as ArrayBuffer;
  downloadBlobFile(
    out,
    filename,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
}
