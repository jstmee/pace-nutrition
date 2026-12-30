import { AppState, Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
import { create } from "zustand";
import { createAutoSync } from "../core/autoSync";
import { useStore } from "./store";

export const healthBridge =
  Platform.OS === "android" && requireOptionalNativeModule("PaceHealth");
export const useSyncState = create(() => ({
  mode: "off",
  notice: "",
  checked: null,
}));
export const autoSync = createAutoSync(
  healthBridge,
  useStore.getState,
  useSyncState.setState,
  () => AppState.currentState === "active",
);

export function watchWeights() {
  if (!autoSync.supported) return;
  let timer;
  function schedule(state) {
    clearTimeout(timer);
    if (state === "active") timer = setTimeout(autoSync.refresh, 750);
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
