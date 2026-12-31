import { maxBytes } from "../core/workbook";
export function pickWorkbook() {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".xlsx";
    input.oncancel = () => resolve();
    input.onchange = async () => {
      try {
        const file = input.files[0];
        if (!file) return resolve();
        if (file.size > maxBytes) throw Error("Select a workbook up to 16 MB.");
        resolve(new Uint8Array(await file.arrayBuffer()));
      } catch (error) {
        reject(error);
      }
    };
    input.click();
  });
}
