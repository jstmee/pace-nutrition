export async function backup(data) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data)], { type: "application/json" }),
  );
  a.download = "pace-backup.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export function readBackup() {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = async () => {
      try {
        resolve(JSON.parse(await input.files[0].text()));
      } catch (e) {
        reject(e);
      }
    };
    input.click();
  });
}
