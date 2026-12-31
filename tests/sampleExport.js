const { zipSync, strToU8 } = require("fflate/browser");
// Synthetic tables only. Include both date encodings used by the exporter.
function sampleExport() {
  const rows = {
    "Calories &amp; Macros": [
      ["Date", "Calories (kcal)", "Protein (g)", "Fat (g)", "Carbs (g)"],
      [45794, 2100, 130, 70, 230],
      [45795, 500, 35, 13, 40],
      [45796, 2200, 140, 70, 240],
      [45797, 0, 0, 0, 0],
    ],
    "Partial Logging": [
      ["Date", "Partial Logging"],
      ["17/05/2025", "No"],
      ["18/05/2025", "Yes"],
      ["21/05/2025", "Yes"],
    ],
    Micronutrients: [
      ["Date", "Sodium (mg)"],
      [45794, 1200],
    ],
    "Scale Weight": [
      ["Date", "Weight (kg)"],
      [45794, 77.2],
      [45795, 77.1],
    ],
    "Weight Trend": [
      ["Date", "Trend Weight (kg)"],
      [45794, 77.12],
    ],
    Expenditure: [
      ["Date", "Expenditure"],
      [45794, 2500],
    ],
    "Food Log Notes": [
      ["Date", "Food Log Notes"],
      ["17/05/2025", "Example"],
    ],
    "Custom Foods": [
      [
        "Food Name",
        "Serving Qty",
        "Serving Size",
        "Serving Weight (g)",
        "Calories (kcal)",
        "Protein (g)",
        "Fat (g)",
        "Carbs (g)",
      ],
      ["Test bar", 1, "bar", 50, 180, 8, 5, 25],
      ["Name only"],
    ],
  };
  const files = {};
  let sheets = "",
    rels = "";
  Object.entries(rows).forEach(([name, table], i) => {
    const n = i + 1;
    sheets += '<sheet name="' + name + '" r:id="rId' + n + '"/>';
    rels +=
      '<Relationship Id="rId' +
      n +
      '" Target="worksheets/sheet' +
      n +
      '.xml"/>';
    const body = table
      .map(
        (row, j) =>
          "<row>" +
          row
            .map(
              (v, k) =>
                '<c r="' +
                String.fromCharCode(65 + k) +
                (j + 1) +
                '">' +
                (typeof v === "string"
                  ? "<is><t>" + v + "</t></is>"
                  : "<v>" + v + "</v>") +
                "</c>",
            )
            .join("") +
          "</row>",
      )
      .join("");
    files["xl/worksheets/sheet" + n + ".xml"] = strToU8(
      "<worksheet><sheetData>" + body + "</sheetData></worksheet>",
    );
  });
  files["xl/workbook.xml"] = strToU8(
    "<workbook><sheets>" + sheets + "</sheets></workbook>",
  );
  files["xl/_rels/workbook.xml.rels"] = strToU8(
    "<Relationships>" + rels + "</Relationships>",
  );
  return zipSync(files);
}
module.exports = { sampleExport };
