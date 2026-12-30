// Only the separate development APK and its Metro server use this identity.
module.exports = ({ config }) => {
  if (process.env.PACE_DEV !== "1") return config;
  return {
    ...config,
    name: "Pace Dev",
    slug: "pace-dev",
    scheme: "pacedev",
    android: { ...config.android, package: "app.pacenutrition.tracker.dev" },
    plugins: [...config.plugins, "expo-dev-client"],
  };
};
