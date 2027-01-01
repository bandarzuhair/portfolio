// Writes a small Excel file inside the browser. An .xlsx file is a zip with a few XML files in it,
// so this needs no library, and nothing leaves the visitor's computer.

const office = "http://schemas.openxmlformats.org";
const sheets = `${office}/spreadsheetml/2006/main`;
const links = `${office}/officeDocument/2006/relationships`;
const relation = (id, type, target) => `<Relationship Id="rId${id}" Type="${links}/${type}" Target="${target}"/>`;
const relations = (...list) => `<Relationships xmlns="${office}/package/2006/relationships">${list.join("")}</Relationships>`;
const contentType = (part, type) => `<Override PartName="/xl/${part}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${type}+xml"/>`;
const safe = (text) => String(text).replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);

// The looks a cell can have, by position: plain, heading, date in the reader's own style, amount.
const [PLAIN, HEADING, DATE, AMOUNT] = [0, 1, 2, 3];
const look = (format, font) => `<xf numFmtId="${format}" fontId="${font}" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>`;
const font = (weight) => `<font>${weight}<sz val="11"/><name val="Calibri"/></font>`;
const styles = `<styleSheet xmlns="${sheets}"><fonts count="2">${font("")}${font("<b/>")}</fonts>`
  + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + `<cellXfs count="4">${look(0, 0)}${look(0, 1)}${look(14, 0)}${look(4, 0)}</cellXfs></styleSheet>`;

function cell(value, row, column) {
  const place = `r="${String.fromCharCode(65 + column)}${row}"`;
  // Excel counts days, and day 25569 is 1 January 1970.
  if (value instanceof Date) return `<c ${place} s="${DATE}"><v>${value.getTime() / 86400000 + 25569}</v></c>`;
  if (typeof value === "number") return `<c ${place} s="${AMOUNT}"><v>${value}</v></c>`;
  return `<c ${place} s="${row === 1 ? HEADING : PLAIN}" t="inlineStr"><is><t>${safe(value ?? "")}</t></is></c>`;
}

function checksum(bytes) {
  let sum = -1;
  for (const byte of bytes) {
    sum ^= byte;
    for (let bit = 0; bit < 8; bit += 1) sum = (sum >>> 1) ^ (sum & 1 ? 0xedb88320 : 0);
  }
  return ~sum >>> 0;
}

const two = (number) => [number & 255, (number >>> 8) & 255];
const four = (number) => [...two(number), ...two(number >>> 16)];

function zip(files) {
  const encoder = new TextEncoder();
  const contents = [];
  const index = [];
  let position = 0;
  for (const [name, text] of files) {
    const title = encoder.encode(name);
    const data = encoder.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${text}`);
    // Version, no flags, no compression, time, 1 January 1980, checksum, size twice, length of the name, nothing extra.
    const facts = [...two(20), ...two(0), ...two(0), ...two(0), ...two(33), ...four(checksum(data)), ...four(data.length), ...four(data.length), ...two(title.length), ...two(0)];
    contents.push(new Uint8Array([...four(0x04034b50), ...facts]), title, data);
    index.push(new Uint8Array([...four(0x02014b50), ...two(20), ...facts, ...two(0), ...two(0), ...two(0), ...four(0), ...four(position)]), title);
    position += 30 + title.length + data.length;
  }
  const size = index.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array([...four(0x06054b50), ...two(0), ...two(0), ...two(files.length), ...two(files.length), ...four(size), ...four(position), ...two(0)]);
  return new Blob([...contents, ...index, end], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

/** rows: the headings first. A Date becomes a date, a number an amount, anything else is text. */
export function excelFile({ name, rows, rightToLeft }) {
  const widths = rows[0].map((_, column) => Math.min(60, 4 + Math.max(...rows.map((row) => (row[column] instanceof Date ? 10 : String(row[column] ?? "").length)))));
  const columns = widths.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`);
  const lines = rows.map((row, i) => `<row r="${i + 1}">${row.map((value, column) => cell(value, i + 1, column)).join("")}</row>`);
  const view = `<sheetView workbookViewId="0"${rightToLeft ? ' rightToLeft="1"' : ""}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView>`;
  return zip([
    ["[Content_Types].xml", `<Types xmlns="${office}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${contentType("workbook", "sheet.main")}${contentType("worksheets/sheet1", "worksheet")}${contentType("styles", "styles")}</Types>`],
    ["_rels/.rels", relations(relation(1, "officeDocument", "xl/workbook.xml"))],
    ["xl/workbook.xml", `<workbook xmlns="${sheets}" xmlns:r="${links}"><bookViews><workbookView/></bookViews><sheets><sheet name="${safe(name)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", relations(relation(1, "worksheet", "worksheets/sheet1.xml"), relation(2, "styles", "styles.xml"))],
    ["xl/worksheets/sheet1.xml", `<worksheet xmlns="${sheets}"><sheetViews>${view}</sheetViews><cols>${columns.join("")}</cols><sheetData>${lines.join("")}</sheetData></worksheet>`],
    ["xl/styles.xml", styles],
  ]);
}
