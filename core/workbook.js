// Read only the tables required for migration. Never evaluate formulas or follow external links.
const { unzipSync, strFromU8 } = require("fflate/browser");
const { SaxesParser } = require("saxes");
const maxBytes = 16 * 1024 * 1024;
function readTables(bytes, names) {
  if (!bytes?.length || bytes.length > maxBytes)
    throw Error("Choose an Excel workbook up to 16 MB.");
  let size = 0;
  const files = unzipSync(bytes, {
    filter(entry) {
      if (
        !/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(
          entry.name,
        )
      )
        return false;
      size += entry.originalSize;
      if (size > 48 * 1024 * 1024 || entry.originalSize > maxBytes)
        throw Error("Workbook too large.");
      return true;
    },
  });
  function xml(file, open, close = () => {}, text = () => {}) {
    if (!files[file]) throw Error("Missing Excel table.");
    const parser = new SaxesParser();
    parser.on("doctype", () => {
      throw Error("Unsupported workbook.");
    });
    parser.on("opentag", (t) => open(t.name.split(":").pop(), t.attributes));
    parser.on("closetag", (t) => close(t.name.split(":").pop()));
    parser.on("text", text);
    parser.write(strFromU8(files[file])).close();
  }
  const links = new Map(),
    sheets = new Map(),
    strings = [];
  xml("xl/_rels/workbook.xml.rels", (tag, a) => {
    if (tag === "Relationship" && !a.TargetMode)
      links.set(
        a.Id,
        a.Target.startsWith("/") ? a.Target.slice(1) : "xl/" + a.Target,
      );
  });
  xml("xl/workbook.xml", (tag, a) => {
    if (tag === "workbookPr" && /^(1|true)$/.test(a.date1904))
      throw Error("Unsupported calendar.");
    if (tag === "sheet" && names.includes(a.name)) {
      if (sheets.has(a.name)) throw Error("Duplicate sheet.");
      sheets.set(a.name, links.get(a["r:id"]));
    }
  });
  if (files["xl/sharedStrings.xml"]) {
    let value = "",
      inText = false;
    xml(
      "xl/sharedStrings.xml",
      (tag) => {
        if (tag === "si") value = "";
        if (tag === "t") inText = true;
      },
      (tag) => {
        if (tag === "t") inText = false;
        if (tag === "si") strings.push(value);
      },
      (s) => {
        if (inText) value += s;
      },
    );
  }
  const result = {};
  for (const [name, path] of sheets) {
    const rows = [];
    let row,
      column,
      type,
      value,
      reading = false;
    xml(
      path,
      (tag, a) => {
        if (tag === "row") row = [];
        if (tag === "c") {
          type = a.t;
          value = "";
          column = 0;
          const ref = /^([A-Z]{1,3})\d+$/.exec(a.r);
          if (!ref || !row) throw Error("Invalid cell.");
          for (const c of ref[1]) column = column * 26 + c.charCodeAt(0) - 64;
          if (column > 256) throw Error("Too many columns.");
        }
        if (tag === "f" || (type === "e" && tag === "v"))
          throw Error("Please export values only.");
        if (tag === "v" || tag === "t") reading = true;
      },
      (tag) => {
        if (tag === "v" || tag === "t") reading = false;
        if (tag === "c" && value !== "") {
          if (type === "s" && strings[value] == null)
            throw Error("Invalid shared string.");
          row[column - 1] = type === "s" ? strings[value] : value;
        }
        if (tag === "row" && row.length) {
          if (rows.length > 30000) throw Error("Too many rows.");
          rows.push(row);
          row = null;
        }
      },
      (s) => {
        if (reading) value += s;
      },
    );
    const [headers, ...body] = rows;
    result[name] = body.map((row) =>
      Object.fromEntries(Array.from(headers, (key, i) => [key, row[i]])),
    );
  }
  return result;
}
module.exports = { readTables, maxBytes };
