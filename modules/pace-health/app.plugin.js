const { withGradleProperties } = require("expo/config-plugins");

// AndroidX Health Connect 1.1.0 requires API 26 at manifest merge time.
module.exports = function withHealthMinimum(config) {
  return withGradleProperties(config, (result) => {
    const key = "android.minSdkVersion";
    const existing = result.modResults.find((item) => item.key === key);
    if (!existing) {
      result.modResults.push({ type: "property", key, value: "26" });
    } else if (Number(existing.value) < 26) {
      existing.value = "26";
    }
    return result;
  });
};
