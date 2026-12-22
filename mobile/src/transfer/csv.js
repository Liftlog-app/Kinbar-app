// CSV in and out. Handles quoted fields, "" inside quotes, new lines inside quotes, a BOM,
// and comma, semicolon or tab files (Strong's Android export uses semicolons).
export function parseCsv(text) {
  const s = String(text || '').replace(/^\uFEFF/, '');
  const first = s.slice(0, s.search(/\r|\n/) < 0 ? s.length : s.search(/\r|\n/));
  const count = (ch) => first.split(ch).length;
  const sep = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0];
  const rows = [];
  let row = [];
  let f = '';
  let q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch !== '"') f += ch;
      else if (s[i + 1] === '"') {
        f += '"';
        i++;
      } else q = false;
    } else if (ch === '"') q = true;
    else if (ch === sep) {
      row.push(f);
      f = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(f);
      if (row.some((x) => x !== '')) rows.push(row);
      row = [];
      f = '';
    } else f += ch;
  }
  row.push(f);
  if (row.some((x) => x !== '')) rows.push(row);
  return rows;
}

const cell = (v) => {
  let s = v == null ? '' : String(v);
  // A name that starts like a formula would run in a spreadsheet.
  if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows) => rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
