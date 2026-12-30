import React, { useEffect, useRef, useState } from "react";
import { Linking, Platform } from "react-native";
import { getHealthBridge, autoSync, useSyncState } from "../storage/autoSync";
import Scale from "lucide-react-native/icons/scale";
import { Btn, Card, Hint, Menu, Page, T, useApp } from "./kit";
import { useStore } from "../storage/store";
import { removeImports } from "../core/health";

import { importWeights } from "../core/importWeights";

export function HealthMenu() {
  const { open } = useApp();
  return Platform.OS === "android" ? (
    <Menu
      icon={Scale}
      title="Health Connect"
      sub="Import weight from Android"
      onPress={() => open("Health")}
    />
  ) : null;
}

export function Health() {
  const bridge = getHealthBridge();
  const { data, change, confirm } = useApp();
  const { mode, checked, notice } = useSyncState();
  const [syncMessage, setSyncMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [update, setUpdate] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const imported = Object.keys(data.days)
    .filter((date) => data.days[date].healthTime != null)
    .sort();
  const count = imported.length;

  async function setSync(next) {
    setBusy(true);
    setSyncMessage("");
    try {
      if (next === "off") await autoSync.disable();
      else {
        const enabled = await autoSync.enable(next === "background");
        if (enabled !== next)
          setSyncMessage(
            "Background access unavailable. Pace will still check while open.",
          );
      }
    } catch {
      setSyncMessage("Check Weight access in Health Connect and try again.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function importNow(full) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setUpdate(false);
    try {
      const result = await importWeights(
        bridge,
        useStore.getState,
        () => mounted.current,
        full,
      );
      if (mounted.current && result) {
        setUpdate(!!result.update);
        setMessage(result.message);
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <Page back title="Health Connect">
      {autoSync.supported && (
        <Card>
          <T bold size={20}>
            Auto-sync weight
          </T>
          <T>
            {mode === "off"
              ? "Off"
              : mode === "background"
                ? "On · including background"
                : "On · while Pace is open"}
          </T>
          <Hint>
            Enable Sync Fit with Health Connect in Google Fit and allow it to
            write Weight. Pace checks the last 30 days when you open it and
            every five minutes while in use.
          </Hint>
          <Hint>
            Background sync also checks about every 15 minutes while closed.
            Android may delay checks. Manual weights take priority.
          </Hint>
          {mode !== "background" && (
            <Btn disabled={busy} primary onPress={() => setSync("background")}>
              Enable background sync
            </Btn>
          )}
          {mode !== "foreground" && (
            <Btn disabled={busy} onPress={() => setSync("foreground")}>
              Sync only while open
            </Btn>
          )}
          {mode !== "off" && (
            <Btn disabled={busy} onPress={() => setSync("off")}>
              Turn off auto-sync
            </Btn>
          )}
          {!!checked && (
            <Hint>
              Last checked in Pace · {new Date(checked).toLocaleString()}
            </Hint>
          )}
          {!!notice && <T>{notice}</T>}
          {!!syncMessage && <T>{syncMessage}</T>}
        </Card>
      )}
      <Card>
        <T bold size={20}>
          Import weigh-ins
        </T>
        <T>
          Full history reads all weight measurements and times still available
          in Health Connect. Android may ask for history access.
        </T>
        <Hint>
          The latest reading per day wins. Manual entries take priority.
        </Hint>
        {bridge && typeof bridge.readWeightRange !== "function" ? (
          <Hint>
            This installed app still has the old Android weight reader. The
            pagination fix requires an updated APK. Wi-Fi refresh only updates
            JavaScript.
          </Hint>
        ) : bridge ? (
          <>
            <Btn primary disabled={busy} onPress={() => importNow(true)}>
              Import full history
            </Btn>
            <Btn disabled={busy} onPress={() => importNow(false)}>
              Import last 30 days
            </Btn>
            {busy && (
              <Hint>Importing… Keep Pace open until this finishes.</Hint>
            )}
          </>
        ) : (
          <Hint>Install the Pace Android APK to use Health Connect.</Hint>
        )}
        {!!message && <T>{message}</T>}
        {update && Platform.Version < 34 && (
          <Btn
            onPress={() =>
              Linking.openURL(
                "https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata",
              )
            }
          >
            Get Health Connect
          </Btn>
        )}
        <Btn
          disabled={busy}
          onPress={async () => {
            try {
              await Linking.sendIntent(
                Platform.Version >= 34
                  ? "android.health.connect.action.HEALTH_HOME_SETTINGS"
                  : "androidx.health.ACTION_HEALTH_CONNECT_SETTINGS",
              );
            } catch {
              setMessage(
                "Search Android Settings for Health Connect, then open App permissions.",
              );
            }
          }}
        >
          Health Connect settings
        </Btn>
      </Card>
      <Card>
        <T bold>
          {count} imported {count === 1 ? "day" : "days"} saved
        </T>
        {count > 0 && (
          <Hint>
            {imported[0]} – {imported.at(-1)}
          </Hint>
        )}
        <Hint>
          Read only. Imported weights stay on this phone and in backups you
          export. Revoking access or deleting data in Health Connect leaves
          these copies in Pace.
        </Hint>
        {count > 0 && (
          <Btn
            danger
            disabled={busy}
            onPress={() =>
              confirm(
                "Turn off auto-sync and remove imported weights from Pace? Manual entries, saved reviews and Health Connect will stay unchanged. A later import can bring readings back.",
                async () => {
                  await autoSync.disable();
                  change({
                    days: removeImports(useStore.getState().data.days),
                  });
                  setMessage("Imported weights removed.");
                },
              )
            }
          >
            Remove imported weights
          </Btn>
        )}
      </Card>
    </Page>
  );
}
