const { mergeWeights } = require("./health");
const { checkStatus } = require("./readWeights");

function createAutoSync(bridge, getStore, publish, active, now = Date.now) {
  let generation = 0;
  let running = false;
  let mode = "off";
  const supported = typeof bridge?.syncSnapshot === "function";

  function apply(rows) {
    if (!Array.isArray(rows)) throw Error("Invalid weight data");
    const { data, change } = getStore();
    const result = mergeWeights(data.days, rows, now());
    if (result.days !== data.days) change({ days: result.days });
  }

  // No prompts during automatic checks. A manual reset or disable cancels late results.
  async function refresh() {
    if (!supported || running || !active() || !getStore().data) return;
    const ticket = generation;
    const valid = () => ticket === generation && active();
    running = true;
    try {
      const snapshot = JSON.parse(await bridge.syncSnapshot());
      if (!valid()) return;
      mode = snapshot.mode;
      publish({ mode });
      if (mode === "off") return;
      if (snapshot.revision) {
        apply(snapshot.rows);
        await bridge.acknowledgeSync(snapshot.revision);
        if (!valid()) return;
      }
      const status = await checkStatus(bridge, valid);
      if (!valid()) return;
      if (status !== "ready") {
        publish({
          notice: "Sync paused. Check Health Connect and allow Weight access.",
        });
        return;
      }
      if (mode === "background") {
        const bg = await bridge.backgroundStatus();
        if (!valid()) return;
        if (bg === "permission" || bg === "unsupported") {
          await bridge.configureSync("foreground");
          if (!valid()) return;
          mode = "foreground";
          publish({ mode });
        }
      }
      const end = now();
      const raw = await bridge.readWeightRange(end - 30 * 86400000, end, 100);
      if (!valid()) return;
      apply(JSON.parse(raw));
      publish({ checked: end, notice: "" });
    } catch {
      if (valid())
        publish({
          notice: "Could not finish syncing. Pace will retry automatically.",
        });
    } finally {
      running = false;
    }
  }

  async function configure(next) {
    if (!supported) return;
    generation++;
    await bridge.configureSync(next);
    mode = next;
    publish({ mode, checked: null, notice: "" });
  }

  async function enable(background) {
    if (!supported) throw Error("Install the updated Pace APK first.");
    let status = await bridge.status();
    if (status === "permission") {
      await bridge.requestWeight();
      status = await bridge.status();
    }
    if (status !== "ready")
      throw Error("Allow Pace to read Weight in Health Connect first.");
    let next = "foreground";
    if (background) {
      let permission = await bridge.backgroundStatus();
      if (permission === "permission") {
        await bridge.requestBackground();
        permission = await bridge.backgroundStatus();
      }
      if (permission === "ready") next = "background";
    }
    await configure(next);
    await refresh();
    return next;
  }
  return { refresh, enable, disable: () => configure("off"), supported };
}
module.exports = { createAutoSync };
