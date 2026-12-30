import React, { useEffect, useRef, useState } from "react";
import { Linking, Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
import Scale from "lucide-react-native/icons/scale";
import { Btn, Card, Hint, Menu, Page, T, useApp } from "./kit";
import { useStore } from "../storage/store";
import { removeImports } from "../core/health";

import { importWeights } from "../core/importWeights";

const bridge =
  Platform.OS === "android" && requireOptionalNativeModule("PaceHealth");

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
  const { data, change, confirm } = useApp();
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
  const count = Object.values(data.days).filter(
    (day) => day.healthTime != null,
  ).length;

  async function importNow() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setUpdate(false);
    try {
      const result = await importWeights(
        bridge,
        useStore.getState,
        () => mounted.current,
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
      <Card>
        <T bold size={20}>
          Import weigh-ins
        </T>
        <T>
          Pace reads weight and measurement times from the last 30 days for your
          trend and weekly reviews.
        </T>
        <Hint>
          The latest reading per day wins. Manual entries take priority. Tap
          import again to pick up new readings.
        </Hint>
        {bridge && typeof bridge.readWeightRange !== "function" ? (
          <Hint>
            This installed app still has the old Android weight reader. The
            pagination fix requires an updated APK. Wi-Fi refresh only updates
            JavaScript.
          </Hint>
        ) : bridge ? (
          <Btn primary disabled={busy} onPress={importNow}>
            {busy ? "Importing…" : "Import weight"}
          </Btn>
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
                "Remove imported weights from Pace? Manual entries, saved reviews and Health Connect will stay unchanged. A later import can bring readings back.",
                () => {
                  change({ days: removeImports(data.days) });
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
