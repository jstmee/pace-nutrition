import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as Picker from "expo-document-picker";
export async function backup(data) {
  const file = new File(Paths.cache, "pace-backup.json");
  try {
    file.create({ overwrite: true });
    file.write(JSON.stringify(data));
    await Sharing.shareAsync(file.uri, { mimeType: "application/json" });
  } finally {
    if (file.exists) file.delete();
  }
}
export async function readBackup() {
  const result = await Picker.getDocumentAsync({
    type: "application/json",
    copyToCacheDirectory: true,
  });
  if (result.canceled) return;
  const file = new File(result.assets[0].uri);
  try {
    return JSON.parse(await file.text());
  } finally {
    if (file.uri.startsWith(Paths.cache.uri) && file.exists) file.delete();
  }
}
