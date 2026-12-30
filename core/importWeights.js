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

function checkNative(value) {
  if (typeof value === "string" && value.startsWith("error:")) {
    throw Object.assign(new Error(), { code: value.slice(6) });
  }
  return value;
}

async function importWeights(bridge, getStore, active) {
  let stage = "STATUS";
  try {
    const status = checkNative(await bridge.status());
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
      if (checkNative(await bridge.status()) !== "ready")
        return { message: permissionHelp };
    }
    if (!active()) return;
    stage = "READ";
    const raw = checkNative(await bridge.readWeights());
    if (!active()) return;
    stage = "DECODE";
    const records = JSON.parse(raw);
    if (!Array.isArray(records)) throw new TypeError();
    if (!records.length)
      return {
        message:
          "No weights in the last 30 days. Check that your scale app writes weight to Health Connect.",
      };
    const { data, change } = getStore();
    const result = mergeWeights(data.days, records);
    stage = "SAVE";
    if (result.days !== data.days) change({ days: result.days });
    return {
      message:
        `${result.added} added · ${result.updated} updated · ${result.manual} manual days kept` +
        (result.skipped
          ? ` · ${result.skipped} invalid or out-of-range readings skipped`
          : ""),
    };
  } catch (error) {
    const type = error?.code || error?.name;
    const code =
      typeof type === "string" && /^[a-zA-Z_]{1,55}$/.test(type)
        ? type
        : "Unknown";
    const help =
      code === "WeightPermission"
        ? permissionHelp
        : code === "WindowInactive"
          ? "Keep Pace visible and tap Import weight again."
          : guidance[stage];
    return { message: `${help} (HC-${stage}-${code})` };
  }
}
module.exports = { importWeights };
