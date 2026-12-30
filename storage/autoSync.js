import { AppState, Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
import { create } from "zustand";
import { createAutoSync } from "../core/autoSync";
import { useStore } from "./store";

let bridge, controller;
export function getHealthBridge() {
  if (Platform.OS !== "android") return null;
  try {
    return (bridge ??= requireOptionalNativeModule("PaceHealth"));
  } catch {
    return null;
  }
}
export const useSyncState = create(() => ({
  mode: "off",
  notice: "",
  checked: null,
}));
// Loading the dashboard must not require an operational Health Connect module.
function getSync() {
  const native = getHealthBridge();
  if (!native) return null;
  return (controller ??= createAutoSync(
    native,
    useStore.getState,
    useSyncState.setState,
    () => AppState.currentState === "active",
  ));
}
export const autoSync = {
  get supported() {
    return !!getSync()?.supported;
  },
  enable: (background) => getSync()?.enable(background),
  disable: () => getSync()?.disable(),
  async refresh() {
    try {
      await getSync()?.refresh();
    } catch {
      useSyncState.setState({
        notice: "Sync is unavailable. Your local logs are still available.",
      });
    }
  },
};

export function watchWeights() {
  if (Platform.OS !== "android") return;
  let timer;
  function schedule(state) {
    clearTimeout(timer);
    if (state === "active") timer = setTimeout(autoSync.refresh, 2000);
  }
  schedule(AppState.currentState);
  const events = AppState.addEventListener("change", schedule);
  const interval = setInterval(autoSync.refresh, 5 * 60 * 1000);
  return () => {
    clearTimeout(timer);
    clearInterval(interval);
    events.remove();
  };
}
