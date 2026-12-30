const { mergeWeights } = require("./health");

const permissionHelp =
  "Open Health Connect → App permissions → Pace Nutrition and allow reading Weight.";
const guidance = {
  STATUS:
    "Could not check Health Connect. Open it and finish setup or install any updates.",
  PERMISSION: permissionHelp,
  READ: "Health Connect could not return weights. Reopen Health Connect and retry in Pace.",
  DECODE: "Pace could not process the readings returned by Android.",
  SAVE: "Pace could not save the weights. Check free space on your phone.",
};

const { checkStatus, readWeights, readHistory } = require("./readWeights");

async function importWeights(bridge, getStore, active, full = false) {
  let stage = "STATUS";
  try {
    const status = await checkStatus(bridge, active);
    if (!active()) return;
    if (status === "update")
      return {
        update: true,
        message: "Install or update Health Connect, then try again.",
      };
    if (status === "unavailable")
      return {
        message: "Health Connect is unavailable on this device or profile.",
      };
    if (status !== "ready" && status !== "permission") throw new Error();
    stage = "PERMISSION";
    if (status === "permission") {
      await bridge.requestWeight();
      if (!active()) return;
      // The actual grant is authoritative, even if the activity result was empty.
      if ((await checkStatus(bridge, active)) !== "ready")
        return { message: permissionHelp };
    }
    if (!active()) return;
    stage = "READ";
    if (full && typeof bridge.historyStatus !== "function")
      return {
        message: "Install the updated Pace APK to import full history.",
      };
    const response = full
      ? await readHistory(bridge, active)
      : await readWeights(bridge, active);
    if (!active()) return;
    const { chunks, missingUntil, code } = response;
    stage = "DECODE";
    const records = chunks.flatMap((raw) => {
      const rows = JSON.parse(raw);
      if (!Array.isArray(rows)) throw new TypeError();
      return rows;
    });
    const partial = missingUntil
      ? " Only checked from " +
        new Date(missingUntil).toLocaleString() +
        " onward. Retry for earlier readings. (HC-READ-" +
        code +
        ")"
      : "";
    if (!records.length)
      return {
        message: partial
          ? "No weights in the checked period." + partial
          : full
            ? "No weight records available in Health Connect. Check that your scale app has shared its history."
            : "No weights in the last 30 days. Check that your scale app writes weight to Health Connect.",
      };
    const { data, change } = getStore();
    const result = mergeWeights(data.days, records);
    stage = "SAVE";
    if (result.days !== data.days) change({ days: result.days });
    return {
      message:
        (full ? "Full history checked. " : "") +
        `${result.added} added · ${result.updated} updated · ${result.manual} manual days kept` +
        (result.skipped
          ? ` · ${result.skipped} invalid or out-of-range readings skipped`
          : "") +
        partial,
    };
  } catch (error) {
    const type = error?.code || error?.name;
    const code =
      typeof type === "string" && /^[a-zA-Z_]{1,55}$/.test(type)
        ? type
        : "Unknown";
    if (code === "HistoryUnavailable")
      return {
        update: true,
        message:
          "This version of Health Connect does not support full history. Check for updates or import the last 30 days.",
      };
    if (
      code === "HistoryPermission" ||
      (full && (code === "SecurityException" || code.endsWith("Access")))
    )
      return {
        message:
          "Allow Weight and history access in Health Connect → App permissions, or use the last 30 days option.",
      };
    const help = code.endsWith("Quota")
      ? "Health Connect has limited requests. Wait before trying again."
      : code.endsWith("Access") || code === "WeightPermission"
        ? permissionHelp
        : code === "WindowInactive"
          ? "Keep Pace visible and tap Import weight again."
          : code.startsWith("Remote")
            ? "Health Connect’s service did not respond successfully. Check for a Health Connect update in Google Play, restart the phone and retry."
            : guidance[stage];
    return { message: `${help} (HC-${stage}-${code})` };
  }
}
module.exports = { importWeights };
