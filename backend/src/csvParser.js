import { parse } from "csv-parse/sync";

function normalizeHeaders(headers) {
  const counts = new Map();

  return headers.map((header, index) => {
    const base = String(header || `column_${index + 1}`).trim() || `column_${index + 1}`;
    const count = (counts.get(base) || 0) + 1;
    counts.set(base, count);
    return count === 1 ? base : `${base}_${count}`;
  });
}

export function parseCsv(buffer) {
  const text = buffer.toString("utf8").replace(/^\uFEFF/, "");
  const rows = parse(text, {
    bom: true,
    skip_empty_lines: true,
    relax_column_count: true,
    trim: true,
  });

  if (!rows.length) return [];

  const headers = normalizeHeaders(rows[0]);
  return rows.slice(1).flatMap((row, index) => {
    if (!row.some((value) => String(value || "").trim())) return [];

    const record = {};
    headers.forEach((header, headerIndex) => {
      record[header] = String(row[headerIndex] || "").trim();
    });
    record._source_row_index = index + 1;
    return [record];
  });
}
