import * as Picker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import { maxBytes } from "../core/workbook";
export async function pickWorkbook() {
  const result = await Picker.getDocumentAsync({
    type: "*/*",
    copyToCacheDirectory: true,
  });
  if (result.canceled) return;
  const asset = result.assets[0];
  const file = new File(asset.uri);
  try {
    if (!/\.xlsx$/i.test(asset.name) || file.size > maxBytes)
      throw Error("Select a MacroFactor .xlsx export up to 16 MB.");
    return await file.bytes();
  } finally {
    if (file.uri.startsWith(Paths.cache.uri) && file.exists) file.delete();
  }
}
